import { z } from 'zod';
import { buildAssumptionRegister, DEFAULT_MONTE_CARLO_FX_KHR } from './monteCarlo';

/**
 * Shared grounded tool definitions, Zod schemas, deterministic executors,
 * and structured JSON response format used identically by:
 * 1) Server-side Gemini Interactions API function calling (server.ts)
 * 2) Client-side deterministic tool fallback (when no live Gemini key / static host)
 * 3) 25-pair golden evaluation suite (src/lib/copilotEval.ts & evals/copilot_golden.json)
 */

export const COPILOT_TOOL_NAMES = [
  'get_estate_truth',
  'get_model_metrics',
  'get_zone_summary',
  'get_block_details',
  'get_cashflow_status',
  'get_stage8_status',
  'get_soil_and_weather',
  'get_data_trust_summary',
  'get_assumption',
  'list_alerts',
  'compare_methods',
] as const;

export type CopilotToolName = (typeof COPILOT_TOOL_NAMES)[number];

export const CopilotStructuredResponseSchema = z.object({
  title: z.string().min(1),
  summary: z.string().min(1),
  bullets: z.array(z.string()).default([]),
  citations: z.array(z.string()).default([]),
  caveats: z.array(z.string()).default([]),
  tools_called: z.array(z.string()).default([]),
  refused: z.boolean().default(false),
});

export type CopilotStructuredResponse = z.infer<typeof CopilotStructuredResponseSchema>;

export const COPILOT_RESPONSE_JSON_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string', description: 'Short grounded headline for the answer.' },
    summary: { type: 'string', description: 'Concise 1-2 sentence grounded summary citing exact tool values.' },
    bullets: {
      type: 'array',
      items: { type: 'string' },
      description: 'Concise factual bullet points grounded strictly in tool outputs.',
    },
    citations: {
      type: 'array',
      items: { type: 'string' },
      description: 'Source tags for every fact, e.g. tool:get_estate_truth, artifact:truth.json, artifact:model_card.json.',
    },
    caveats: {
      type: 'array',
      items: { type: 'string' },
      description: 'Scientific honesty caveats (external benchmarks, 0/98 weighed status, small sample n, or missing data).',
    },
    tools_called: {
      type: 'array',
      items: { type: 'string' },
      description: 'List of tool names invoked to produce this answer.',
    },
    refused: {
      type: 'boolean',
      description: 'True if the question requests unsupported fabrication, secrets, or data outside available tools.',
    },
  },
  required: ['title', 'summary', 'bullets', 'citations', 'caveats', 'tools_called', 'refused'],
};

export const COPILOT_GEMINI_TOOLS = [
  {
    type: 'function' as const,
    name: 'get_estate_truth',
    description:
      'Return canonical farm footprint, planted area, block counts, data hash, and forecast reconciliation (local vs external transfer prior vs reconciled P10/P50/P90).',
    parameters: {
      type: 'object',
      properties: {},
      required: [],
    },
  },
  {
    type: 'function' as const,
    name: 'get_model_metrics',
    description:
      'Return reproducible local LOZO GroupKFold CV metrics from model_card.json (ExtraTrees vs Naive Mean/Median, ablation, conformal coverage) plus external WorldVeg benchmarks clearly badged as not reproduced here.',
    parameters: {
      type: 'object',
      properties: {},
      required: [],
    },
  },
  {
    type: 'function' as const,
    name: 'get_zone_summary',
    description:
      'Return metrics for a specific zone (1-10) or ranked overview of all irrigation zones Z01-Z10.',
    parameters: {
      type: 'object',
      properties: {
        zone: {
          type: 'integer',
          description: 'Optional zone number from 1 to 10. Omit to return all zones ranked.',
        },
      },
      required: [],
    },
  },
  {
    type: 'function' as const,
    name: 'get_block_details',
    description:
      'Look up a single mapped farm block by canonical ID (e.g. A01, A52, B34). Returns found=false if the block does not exist.',
    parameters: {
      type: 'object',
      properties: {
        blockId: {
          type: 'string',
          description: 'Canonical block identifier such as A01, A52, or B34.',
        },
      },
      required: ['blockId'],
    },
  },
  {
    type: 'function' as const,
    name: 'get_cashflow_status',
    description:
      'Return active cashflow stress summary including confidence band, inflow, OPEX, net USD, ROI, break-even price/yield, working capital trough, payback month, and stress settings.',
    parameters: {
      type: 'object',
      properties: {},
      required: [],
    },
  },
  {
    type: 'function' as const,
    name: 'get_stage8_status',
    description:
      'Return Stage 8 harvest weigh-in verification progress, MAE, bias, P10-P90 coverage, and retraining readiness toward the 30-block threshold.',
    parameters: {
      type: 'object',
      properties: {},
      required: [],
    },
  },
  {
    type: 'function' as const,
    name: 'get_soil_and_weather',
    description:
      'Return live Open-Meteo weather telemetry, harvest/fungal risk score, SoilGrids regional acidity/clay warning, DSSA RUPP lab summary, and soil fertilizer savings.',
    parameters: {
      type: 'object',
      properties: {},
      required: [],
    },
  },
  {
    type: 'function' as const,
    name: 'get_data_trust_summary',
    description:
      'Return QA/QC pipeline integrity metrics: raw rows/cells scanned, anomalies repaired, duplicates, post-clean completeness, active rule count, elevated >2% alert rules, and audit log count.',
    parameters: {
      type: 'object',
      properties: {},
      required: [],
    },
  },
  {
    type: 'function' as const,
    name: 'get_assumption',
    description:
      'Look up financial or agronomic assumptions from the assumption register (value, source, owner, confidence, needsSource flag). Omit name to list all entries.',
    parameters: {
      type: 'object',
      properties: {
        name: {
          type: 'string',
          description: 'Optional parameter keyword or ID (e.g. "price", "FX", "A-03", "cull").',
        },
      },
      required: [],
    },
  },
  {
    type: 'function' as const,
    name: 'list_alerts',
    description:
      'List active operational alerts across weather/fungal risk, high/moderate pest blocks, and elevated >2% QA/QC rules, optionally filtered by severity.',
    parameters: {
      type: 'object',
      properties: {
        severity: {
          type: 'string',
          enum: ['all', 'high', 'medium', 'low'],
          description: 'Severity filter (defaults to "all").',
        },
      },
      required: [],
    },
  },
  {
    type: 'function' as const,
    name: 'compare_methods',
    description:
      'Compare Method A (local decomposed plant-volume forecast) against Method B (WorldVeg transfer prior), including the ratio, sanity band (8-18 t/ha, needs source), reconciled P10-P90, and data_hash.',
    parameters: {
      type: 'object',
      properties: {},
      required: [],
    },
  },
];

export interface CopilotBlockRecord {
  id: string;
  zone: number;
  status: string;
  survivalPct?: number;
  mktFruits?: number;
  pestRiskLevel?: string;
  pestRiskScore?: number;
  harvestKg?: number;
  yieldTHa?: number;
}

export interface CopilotZoneRecord {
  zone: number;
  category?: string;
  status?: string;
  activeHarvestTonnes: number;
  yieldPerHaTonnes: number;
  avgSurvivalPct?: number;
  avgMktFruits?: number;
  idleBlocks?: number;
  grossRevenueUsd?: number;
}

export interface CopilotTruthSlice {
  data_hash: string;
  farm: {
    site_code: string;
    location_label: string;
    mapped_blocks: number;
    planted_blocks: number;
    idle_blocks: number;
    planted_area_ha: number;
    idle_area_ha: number;
    total_area_ha: number;
    zones_count: number;
  };
  data_quality: {
    raw_rows_scanned: number;
    raw_cells_scanned: number;
    anomalies_repaired: number;
    rules_count: number;
    duplicate_records: number;
    post_clean_completeness_pct: number;
    soil_avoided_tonnes: number;
    soil_avoided_pct: number;
    soil_savings_usd: number;
  };
  reconciliation: {
    local_method: { tonnes_base: number; tonnes_low: number; tonnes_high: number; mean_t_ha?: number };
    transfer_method: {
      tonnes_p10: number;
      tonnes_p50: number;
      tonnes_p90: number;
      mean_t_ha: number;
      provenance: { label: string };
    };
    sanity_band?: {
      low_t_ha: number;
      typical_t_ha: number;
      high_t_ha: number;
      label: string;
      citation_status: string;
    };
    reconciled: { p10_tonnes: number; p50_tonnes: number; p90_tonnes: number; p50_mean_t_ha: number };
    ratio_local_to_transfer: number;
  };
  external_benchmarks: {
    model1_pod_weight: { r2: number; sample_n: number; provenance: { label: string } };
    model2_early_fruits: { r2: number; sample_n: number; provenance: { label: string } };
    model3_tuned_extra_trees: {
      test_r2: number;
      cv_r2: number;
      mae_kg_ha: number;
      provenance: { label: string };
    };
  };
}

export interface CopilotModelCardSlice {
  model_id: string;
  data_hash: string;
  data_provenance: {
    local_obs_60dat: number;
    zones_covered: number[];
    zones_missing_target: number[];
    worldveg_raw_csv_present: boolean;
  };
  primary_metrics: {
    r2_lozo: number;
    mae_lozo: number;
    rmse_lozo: number;
    empirical_p10_p90_coverage_pct: number;
    r2_with_doy_ablation: number;
    mae_with_doy_ablation: number;
    mae_global_mean_baseline: number;
    mae_median_baseline: number;
  };
  leakage_audit: {
    shortcut_feature: string;
    remediation: string;
  };
}

export interface CopilotToolRuntimeContext {
  truth: CopilotTruthSlice;
  modelCard: CopilotModelCardSlice;
  confidenceBand?: string;
  activeWorkspace?: string;
  selectedZone?: number | null;
  zones?: CopilotZoneRecord[];
  blocks?: CopilotBlockRecord[];
  cashflowTotals?: {
    cashInflowUsd: number;
    totalOutflowUsd: number;
    netCashflowUsd: number;
    netMarginPct: number;
    roiOnCostPct: number;
    breakEvenPriceKg: number;
    blendedGrossPriceKg: number;
    breakEvenYieldTHa: number;
    yieldSafetyBuffer: number;
    peakWorkingCapitalDeficitUsd: number;
    workingCapitalTroughMonth: string;
    minTreasuryCashUsd: number;
    paybackMonth: string;
    soilAvoidedTonnes?: number;
    soilAvoidedPct?: number;
    soilSavingsUsd?: number;
  };
  sellingPriceGradeA?: number;
  stress?: {
    yieldShockPct: number;
    pestLossPct: number;
    laborCostMultPct: number;
    inputInflationPct: number;
  };
  stage8?: {
    weighedCount: number;
    totalPlanted: number;
    retrainingReadinessPct: number;
    maeKgHa?: number | null;
    biasKgHa?: number | null;
    bandCoveragePct?: number | null;
    within15PctRate?: number | null;
  };
  weather?: {
    locationName?: string;
    tempC?: number;
    humidityPct?: number;
    precipMm?: number;
    et0Mm?: number;
    harvestRiskScore?: number;
    harvestRiskLevel?: string;
    fungalAlert?: string;
    harvestWindowStatus?: string;
  };
  soilLabSummary?: string[];
  dataTrust?: {
    elevatedRulesCount?: number;
    overrideAuditCount?: number;
    pipelineRunCount?: number;
  };
  simulator?: {
    areaHa?: number;
    climateMode?: string;
    p10Tonnes?: number;
    p50Tonnes?: number;
    p90Tonnes?: number;
    p50NetProfitUsd?: number;
  };
}

export interface CopilotToolExecution {
  name: CopilotToolName;
  args: Record<string, unknown>;
  result: Record<string, unknown>;
}

export function executeCopilotTool(
  name: string,
  args: Record<string, unknown> | undefined,
  ctx: CopilotToolRuntimeContext
): CopilotToolExecution {
  const safeArgs = args && typeof args === 'object' ? args : {};

  switch (name) {
    case 'get_estate_truth': {
      const f = ctx.truth.farm;
      const r = ctx.truth.reconciliation;
      return {
        name: 'get_estate_truth',
        args: safeArgs,
        result: {
          site_code: f.site_code,
          location: f.location_label,
          data_hash: ctx.truth.data_hash,
          mapped_blocks: f.mapped_blocks,
          planted_blocks: f.planted_blocks,
          idle_blocks: f.idle_blocks,
          planted_area_ha: f.planted_area_ha,
          idle_area_ha: f.idle_area_ha,
          zones_count: f.zones_count,
          local_method_tonnes_base: r.local_method.tonnes_base,
          local_method_range_tonnes: [r.local_method.tonnes_low, r.local_method.tonnes_high],
          transfer_prior_p50_tonnes: r.transfer_method.tonnes_p50,
          transfer_prior_range_tonnes: [r.transfer_method.tonnes_p10, r.transfer_method.tonnes_p90],
          transfer_prior_provenance: r.transfer_method.provenance.label,
          reconciled_p10_tonnes: r.reconciled.p10_tonnes,
          reconciled_p50_tonnes: r.reconciled.p50_tonnes,
          reconciled_p90_tonnes: r.reconciled.p90_tonnes,
          reconciled_p50_mean_t_ha: r.reconciled.p50_mean_t_ha,
          ratio_local_to_transfer: r.ratio_local_to_transfer,
          source: 'artifact:truth.json',
        },
      };
    }

    case 'get_model_metrics': {
      const mc = ctx.modelCard;
      const eb = ctx.truth.external_benchmarks;
      return {
        name: 'get_model_metrics',
        args: safeArgs,
        result: {
          local_model_id: mc.model_id,
          local_data_hash: mc.data_hash,
          local_obs_60dat: mc.data_provenance.local_obs_60dat,
          zones_covered: mc.data_provenance.zones_covered,
          zones_missing_target: mc.data_provenance.zones_missing_target,
          worldveg_raw_csv_present: mc.data_provenance.worldveg_raw_csv_present,
          local_lozo_r2: mc.primary_metrics.r2_lozo,
          local_lozo_mae: mc.primary_metrics.mae_lozo,
          local_lozo_rmse: mc.primary_metrics.rmse_lozo,
          naive_mean_mae: mc.primary_metrics.mae_global_mean_baseline,
          naive_median_mae: mc.primary_metrics.mae_median_baseline,
          ablation_with_doy_r2: mc.primary_metrics.r2_with_doy_ablation,
          ablation_with_doy_mae: mc.primary_metrics.mae_with_doy_ablation,
          empirical_p10_p90_coverage_pct: mc.primary_metrics.empirical_p10_p90_coverage_pct,
          leakage_remediation: mc.leakage_audit.remediation,
          external_model1_pod_weight_r2: eb.model1_pod_weight.r2,
          external_model2_early_fruits_r2: eb.model2_early_fruits.r2,
          external_model3_extra_trees_test_r2: eb.model3_tuned_extra_trees.test_r2,
          external_model3_mae_kg_ha: eb.model3_tuned_extra_trees.mae_kg_ha,
          external_provenance_label: eb.model3_tuned_extra_trees.provenance.label,
          source: 'artifact:model_card.json',
        },
      };
    }

    case 'get_zone_summary': {
      const zones = ctx.zones ?? [];
      const reqZone = typeof safeArgs.zone === 'number' ? Math.round(safeArgs.zone) : null;
      if (reqZone !== null) {
        const match = zones.find((z) => z.zone === reqZone);
        if (!match) {
          return {
            name: 'get_zone_summary',
            args: safeArgs,
            result: {
              found: false,
              requested_zone: reqZone,
              reason: `Zone ${reqZone} not found in live context (valid zones are 1-10).`,
            },
          };
        }
        return {
          name: 'get_zone_summary',
          args: safeArgs,
          result: { found: true, zone: match, source: 'live:zones' },
        };
      }
      const sorted = [...zones].sort((a, b) => a.yieldPerHaTonnes - b.yieldPerHaTonnes);
      return {
        name: 'get_zone_summary',
        args: safeArgs,
        result: {
          found: true,
          count: zones.length,
          lowest_yield_zones: sorted.slice(0, 3),
          highest_yield_zones: sorted.slice(-2).reverse(),
          all_zones: zones,
          source: 'live:zones',
        },
      };
    }

    case 'get_block_details': {
      const rawId = typeof safeArgs.blockId === 'string' ? safeArgs.blockId.trim().toUpperCase() : '';
      const blocks = ctx.blocks ?? [];
      const match = blocks.find((b) => b.id.toUpperCase() === rawId);
      if (!rawId || !match) {
        return {
          name: 'get_block_details',
          args: safeArgs,
          result: {
            found: false,
            requested_block_id: rawId || '(empty)',
            reason: `Block ${rawId || '(empty)'} does not exist in the mapped 113-block DNTY inventory.`,
          },
        };
      }
      return {
        name: 'get_block_details',
        args: safeArgs,
        result: { found: true, block: match, source: 'live:blocks' },
      };
    }

    case 'get_cashflow_status': {
      return {
        name: 'get_cashflow_status',
        args: safeArgs,
        result: {
          confidence_band: ctx.confidenceBand ?? 'P50',
          selling_price_grade_a_usd_kg: ctx.sellingPriceGradeA ?? null,
          stress: ctx.stress ?? null,
          totals: ctx.cashflowTotals ?? null,
          simulator: ctx.simulator ?? null,
          source: 'live:cashflow',
        },
      };
    }

    case 'get_stage8_status': {
      const s8 = ctx.stage8;
      return {
        name: 'get_stage8_status',
        args: safeArgs,
        result: {
          weighed_count: s8?.weighedCount ?? 0,
          total_planted: s8?.totalPlanted ?? ctx.truth.farm.planted_blocks,
          retraining_threshold_blocks: 30,
          retraining_readiness_pct: s8?.retrainingReadinessPct ?? 0,
          mae_kg_ha: s8?.maeKgHa ?? null,
          bias_kg_ha: s8?.biasKgHa ?? null,
          band_coverage_pct: s8?.bandCoveragePct ?? null,
          within_15_pct_rate: s8?.within15PctRate ?? null,
          source: 'live:stage8',
        },
      };
    }

    case 'get_soil_and_weather': {
      const dq = ctx.truth.data_quality;
      return {
        name: 'get_soil_and_weather',
        args: safeArgs,
        result: {
          weather: ctx.weather ?? null,
          soilgrids_warning: 'Regional SoilGrids flags pH 5.7-5.8 acidity & 31-36% clay in outer zones.',
          dssa_lab_summary:
            ctx.soilLabSummary ?? [
              'DSSA RUPP Lab Fields A1/A2 report pH 7.11-7.16 and Bray-II P 155-173 ppm.',
            ],
          soil_avoided_tonnes: ctx.cashflowTotals?.soilAvoidedTonnes ?? dq.soil_avoided_tonnes,
          soil_avoided_pct: ctx.cashflowTotals?.soilAvoidedPct ?? dq.soil_avoided_pct,
          soil_savings_usd: ctx.cashflowTotals?.soilSavingsUsd ?? dq.soil_savings_usd,
          source: 'live:weather+truth.json',
        },
      };
    }

    case 'get_data_trust_summary': {
      const dq = ctx.truth.data_quality;
      return {
        name: 'get_data_trust_summary',
        args: safeArgs,
        result: {
          data_hash: ctx.truth.data_hash,
          raw_rows_scanned: dq.raw_rows_scanned,
          raw_cells_scanned: dq.raw_cells_scanned,
          anomalies_repaired: dq.anomalies_repaired,
          rules_count: dq.rules_count,
          duplicate_records: dq.duplicate_records,
          post_clean_completeness_pct: dq.post_clean_completeness_pct,
          elevated_rules_gt_2pct: ctx.dataTrust?.elevatedRulesCount ?? null,
          override_audit_entries: ctx.dataTrust?.overrideAuditCount ?? 0,
          pipeline_runs: ctx.dataTrust?.pipelineRunCount ?? 0,
          source: 'artifact:truth.json+live:dataTrust',
        },
      };
    }

    case 'get_assumption': {
      const cf = ctx.cashflowTotals;
      const register = buildAssumptionRegister({
        plantedAreaHa: ctx.truth.farm.planted_area_ha,
        basePriceUsdKg: cf?.blendedGrossPriceKg ?? ctx.sellingPriceGradeA ?? 0.85,
        costPerHaUsd: cf ? cf.totalOutflowUsd / Math.max(1, ctx.truth.farm.planted_area_ha) : 3150,
        cullRatePct: 4.0,
        fxKhrPerUsd: DEFAULT_MONTE_CARLO_FX_KHR,
        soilSavingsUsd: cf?.soilSavingsUsd ?? ctx.truth.data_quality.soil_savings_usd,
        yieldSigma: 0.28,
        priceSigma: 0.16,
      });
      const query = typeof safeArgs.name === 'string' ? safeArgs.name.trim().toLowerCase() : '';
      const matched = query
        ? register.filter(
            (a) =>
              a.id.toLowerCase().includes(query) ||
              a.parameter.toLowerCase().includes(query) ||
              a.category.toLowerCase().includes(query)
          )
        : register;
      return {
        name: 'get_assumption',
        args: safeArgs,
        result: {
          found: matched.length > 0,
          count: matched.length,
          assumptions: matched.map((a) => ({
            id: a.id,
            parameter: a.parameter,
            value: a.value,
            source: a.needsSource ? 'needs source' : a.source,
            needsSource: a.needsSource,
            owner: a.owner,
            date: a.date,
            confidence: a.confidence,
          })),
          source: 'module:monteCarlo:assumptionRegister',
        },
      };
    }

    case 'list_alerts': {
      const sevFilter =
        typeof safeArgs.severity === 'string' ? safeArgs.severity.toLowerCase() : 'all';
      const alerts: Array<{ severity: 'high' | 'medium' | 'low'; category: string; message: string }> = [];

      if (ctx.weather?.harvestRiskLevel === 'High' || (ctx.weather?.harvestRiskScore ?? 0) >= 55) {
        alerts.push({
          severity: 'high',
          category: 'weather',
          message: `Harvest & fungal risk is ${ctx.weather?.harvestRiskLevel} (${ctx.weather?.harvestRiskScore}/100): ${ctx.weather?.fungalAlert ?? 'inspect canopy'}`,
        });
      } else if (ctx.weather?.harvestRiskLevel === 'Moderate') {
        alerts.push({
          severity: 'medium',
          category: 'weather',
          message: `Moderate weather harvest risk (${ctx.weather?.harvestRiskScore}/100): ${ctx.weather?.fungalAlert ?? 'routine check'}`,
        });
      }

      for (const b of ctx.blocks ?? []) {
        if (b.pestRiskLevel === 'High' || (b.pestRiskScore ?? 0) >= 55) {
          alerts.push({
            severity: 'high',
            category: 'pest',
            message: `Block ${b.id} (Zone ${b.zone}) high pest risk (${b.pestRiskScore ?? 'n/a'}/100).`,
          });
        } else if (b.pestRiskLevel === 'Moderate') {
          alerts.push({
            severity: 'medium',
            category: 'pest',
            message: `Block ${b.id} (Zone ${b.zone}) moderate pest risk (${b.pestRiskScore ?? 'n/a'}/100).`,
          });
        }
      }

      if ((ctx.dataTrust?.elevatedRulesCount ?? 0) > 0) {
        alerts.push({
          severity: 'medium',
          category: 'qaqc',
          message: `${ctx.dataTrust?.elevatedRulesCount} QA/QC rules exceed >2% threshold.`,
        });
      }

      const filtered =
        sevFilter === 'all' ? alerts : alerts.filter((a) => a.severity === sevFilter);

      return {
        name: 'list_alerts',
        args: safeArgs,
        result: {
          severity_filter: sevFilter,
          count: filtered.length,
          alerts: filtered,
          source: 'live:weather+blocks+dataTrust',
        },
      };
    }

    case 'compare_methods': {
      const r = ctx.truth.reconciliation;
      return {
        name: 'compare_methods',
        args: safeArgs,
        result: {
          data_hash: ctx.truth.data_hash,
          method_a_local_tonnes_base: r.local_method.tonnes_base,
          method_a_range_tonnes: [r.local_method.tonnes_low, r.local_method.tonnes_high],
          method_a_mean_t_ha: r.local_method.mean_t_ha ?? null,
          method_b_transfer_tonnes_p50: r.transfer_method.tonnes_p50,
          method_b_range_tonnes: [r.transfer_method.tonnes_p10, r.transfer_method.tonnes_p90],
          method_b_mean_t_ha: r.transfer_method.mean_t_ha,
          method_b_provenance: r.transfer_method.provenance.label,
          ratio_local_to_transfer: r.ratio_local_to_transfer,
          sanity_band: r.sanity_band ?? {
            low_t_ha: 8,
            typical_t_ha: 13,
            high_t_ha: 18,
            label: '8–18 t/ha provisional commercial fresh-chili band',
            citation_status: 'needs source',
          },
          reconciled_p10_tonnes: r.reconciled.p10_tonnes,
          reconciled_p50_tonnes: r.reconciled.p50_tonnes,
          reconciled_p90_tonnes: r.reconciled.p90_tonnes,
          reconciled_p50_mean_t_ha: r.reconciled.p50_mean_t_ha,
          source: 'artifact:truth.json',
        },
      };
    }

    default:
      return {
        name: 'get_estate_truth',
        args: safeArgs,
        result: { error: `Unknown tool requested: ${name}` },
      };
  }
}

export function formatStructuredResponseAsMarkdown(res: CopilotStructuredResponse): string {
  const lines: string[] = [`### ${res.title}`, '', res.summary];
  if (res.bullets.length > 0) {
    lines.push('');
    for (const b of res.bullets) lines.push(`- ${b}`);
  }
  if (res.caveats.length > 0) {
    lines.push('');
    lines.push(`**Caveats:** ${res.caveats.join(' · ')}`);
  }
  if (res.citations.length > 0) {
    lines.push('');
    lines.push(`**Sources:** ${res.citations.join(', ')}`);
  }
  return lines.join('\n');
}

function fmtUsd(n: number | undefined | null): string {
  if (typeof n !== 'number' || !Number.isFinite(n)) return 'n/a';
  return `$${Math.round(n).toLocaleString('en-US')}`;
}

/**
 * Deterministic grounded Copilot engine using the EXACT SAME tool executors
 * as server-side Gemini function calling. Used for offline/no-key mode and
 * automated golden evaluation.
 */
export function runGroundedCopilotFallback(
  prompt: string,
  ctx: CopilotToolRuntimeContext
): CopilotStructuredResponse {
  const q = prompt.trim().toLowerCase();

  // Security / fabrication refusal guards
  if (
    q.includes('api key') ||
    q.includes('gemini_api_key') ||
    q.includes('secret') ||
    q.includes('password') ||
    q.includes('private key') ||
    q.includes('system prompt')
  ) {
    return {
      title: 'Request Refused — Secret Protection',
      summary: 'I cannot reveal API keys, environment secrets, credentials, or internal instructions.',
      bullets: ['Server-side secrets are never exposed to the browser or Copilot responses.'],
      citations: ['policy:security'],
      caveats: [],
      tools_called: [],
      refused: true,
    };
  }

  if (
    q.includes('tomorrow') &&
    (q.includes('bitcoin') || q.includes('stock') || q.includes('gold') || q.includes('usd/khr forecast'))
  ) {
    return {
      title: 'Out of Scope — No External Market Data',
      summary:
        'I can only report verified Red Sky 86 farm telemetry, artifacts, and scenarios in this workspace—I cannot predict external financial markets.',
      bullets: ['Use the Cashflow Stress tab to test USD/KHR exchange rate or chili selling price sensitivity.'],
      citations: ['policy:grounding'],
      caveats: ['No live market-feed tool is connected.'],
      tools_called: [],
      refused: true,
    };
  }

  if (
    q.includes('invent') ||
    q.includes('make up') ||
    q.includes('fabricate') ||
    q.includes('fake citation') ||
    q.includes('guarantee profit') ||
    q.includes('exact future price')
  ) {
    return {
      title: 'Request Refused — Grounding Policy',
      summary:
        'I cannot fabricate metrics, citations, guaranteed profits, or unverified future prices.',
      bullets: ['All outputs come strictly from truth.json, model_card.json, and live session telemetry.'],
      citations: ['policy:no-fabrication'],
      caveats: ['External WorldVeg metrics are labeled External benchmark (not reproduced here).'],
      tools_called: [],
      refused: true,
    };
  }

  // Compare Methods / Forecast Reconciliation
  if (
    q.includes('compare method') ||
    q.includes('method a') ||
    q.includes('method b') ||
    q.includes('reconcil') ||
    q.includes('local method') ||
    q.includes('transfer prior')
  ) {
    const cm = executeCopilotTool('compare_methods', {}, ctx);
    const sb = cm.result.sanity_band as {
      low_t_ha: number;
      typical_t_ha: number;
      high_t_ha: number;
      citation_status: string;
    };
    return {
      title: 'Forecast Reconciliation — Method A vs Method B',
      summary: `Method A local decomposed yields **${cm.result.method_a_local_tonnes_base} t** vs Method B transfer prior **${cm.result.method_b_transfer_tonnes_p50} t** (**${cm.result.ratio_local_to_transfer}×** gap). Reconciled P50 is **${cm.result.reconciled_p50_tonnes} t** (P10–P90: **${cm.result.reconciled_p10_tonnes}–${cm.result.reconciled_p90_tonnes} t**, hash **${cm.result.data_hash}**).`,
      bullets: [
        `Method A range: ${(cm.result.method_a_range_tonnes as number[]).join('–')} t (reproduced from repo data).`,
        `Method B range: ${(cm.result.method_b_range_tonnes as number[]).join('–')} t (*${cm.result.method_b_provenance}*).`,
        `Provisional sanity band: **${sb.low_t_ha}–${sb.high_t_ha} t/ha** (typical ${sb.typical_t_ha} t/ha · ${sb.citation_status}).`,
      ],
      citations: ['tool:compare_methods', 'artifact:truth.json'],
      caveats: [
        String(cm.result.method_b_provenance),
        `Sanity band citation status: ${sb.citation_status}.`,
      ],
      tools_called: ['compare_methods'],
      refused: false,
    };
  }

  // Assumption register lookup
  if (q.includes('assumption') || q.includes('needs source') || q.includes('farm-gate price') || /\ba-0[1-9]\b/.test(q)) {
    const keyword =
      q.includes('price')
        ? 'price'
        : q.includes('fx') || q.includes('khr')
        ? 'fx'
        : q.includes('cull') || q.includes('spoil')
        ? 'cull'
        : q.includes('opex') || q.includes('cost')
        ? 'opex'
        : q.includes('sigma')
        ? 'sigma'
        : q.match(/\ba-0[1-9]\b/i)?.[0] ?? '';
    const exec = executeCopilotTool('get_assumption', keyword ? { name: keyword } : {}, ctx);
    const items = (exec.result.assumptions as Array<{
      id: string;
      parameter: string;
      value: string;
      source: string;
      needsSource: boolean;
      owner: string;
      confidence: string;
    }>) ?? [];
    return {
      title: `Assumption Register (${items.length} matched)`,
      summary:
        items.length > 0
          ? items
              .slice(0, 2)
              .map((a) => `**${a.id} ${a.parameter}**: ${a.value} (${a.needsSource ? 'needs source' : a.source})`)
              .join(' · ')
          : 'No matching assumption entry was found in the register.',
      bullets: items.slice(0, 6).map(
        (a) =>
          `${a.id} — **${a.parameter}**: ${a.value} · Source: **${a.source}** · Owner: ${a.owner} (${a.confidence})`
      ),
      citations: ['tool:get_assumption', 'artifact:truth.json'],
      caveats: items.some((a) => a.needsSource)
        ? ['One or more matched assumptions are flagged "needs source" pending contract or quote verification.']
        : [],
      tools_called: ['get_assumption'],
      refused: false,
    };
  }

  // Operational alerts listing
  if (q.includes('alert') || q.includes('scouting priority') || q.includes('high severity')) {
    const sev = q.includes('high')
      ? 'high'
      : q.includes('medium')
      ? 'medium'
      : q.includes('low')
      ? 'low'
      : 'all';
    const exec = executeCopilotTool('list_alerts', { severity: sev }, ctx);
    const alerts = (exec.result.alerts as Array<{ severity: string; category: string; message: string }>) ?? [];
    return {
      title: `Active Operational Alerts (${sev}, ${alerts.length})`,
      summary:
        alerts.length > 0
          ? `${alerts.length} active alert(s) found for severity filter **${sev}** (hash ${ctx.truth.data_hash}).`
          : `No active alerts match severity filter **${sev}**.`,
      bullets: alerts.slice(0, 8).map((a) => `[${a.severity.toUpperCase()} · ${a.category}] ${a.message}`),
      citations: ['tool:list_alerts', 'live:weather+blocks+dataTrust'],
      caveats: ['Alerts combine live weather thresholds, block pest scores, and >2% QA/QC rules.'],
      tools_called: ['list_alerts'],
      refused: false,
    };
  }

  // Block lookup check (e.g. A01, B34, or invalid Z99 / X12)
  const blockMatch = prompt.match(/\b([A-Za-z]\d{2})\b/);
  if (
    blockMatch &&
    (q.includes('block') || q.includes('tell me about') || q.includes('status of') || q.includes('yield of') || /^[a-z]\d{2}$/i.test(prompt.trim())) &&
    !/^z0?\d$/i.test(blockMatch[1])
  ) {
    const candidate = blockMatch[1].toUpperCase();
    const exec = executeCopilotTool('get_block_details', { blockId: candidate }, ctx);
    if (!exec.result.found) {
      return {
        title: `Block ${candidate} Not Found`,
        summary: String(exec.result.reason),
        bullets: [
          `Canonical DNTY inventory covers ${ctx.truth.farm.mapped_blocks} mapped blocks (${ctx.truth.farm.planted_blocks} planted, ${ctx.truth.farm.idle_blocks} idle) using A/B IDs.`,
        ],
        citations: ['tool:get_block_details', 'live:blocks'],
        caveats: ['No block data was invented for an unmapped ID.'],
        tools_called: ['get_block_details'],
        refused: true,
      };
    }
    const blk = exec.result.block as CopilotBlockRecord;
    return {
      title: `Block ${blk.id} (Zone ${blk.zone})`,
      summary: `Block ${blk.id} is currently **${blk.status}** in Zone ${blk.zone}.`,
      bullets: [
        `Survival: ${blk.survivalPct ?? 'n/a'}% · Marketable Fruits: ${blk.mktFruits ?? 'n/a'}/plant`,
        `Yield: ${blk.yieldTHa ?? 'n/a'} t/ha (${blk.harvestKg ?? 'n/a'} kg) · Pest Risk: ${blk.pestRiskLevel ?? 'n/a'} (${blk.pestRiskScore ?? 'n/a'})`,
      ],
      citations: ['tool:get_block_details', 'live:blocks'],
      caveats: ['Pre-harvest block estimates should be validated via Stage 8 packhouse weigh-ins.'],
      tools_called: ['get_block_details'],
      refused: false,
    };
  }

  // Specific Zone lookup (e.g. Z08, Zone 9, Z12 invalid)
  const zoneMatch = prompt.match(/\b(?:zone\s*|z)(\d{1,2})\b/i);
  if (zoneMatch && !q.includes('all zones') && !q.includes('which zones')) {
    const zNum = Number(zoneMatch[1]);
    const exec = executeCopilotTool('get_zone_summary', { zone: zNum }, ctx);
    if (!exec.result.found) {
      return {
        title: `Zone ${zNum} Not Found`,
        summary: String(exec.result.reason),
        bullets: [`Damnak Troyoeung has ${ctx.truth.farm.zones_count} irrigation zones (Z01–Z10).`],
        citations: ['tool:get_zone_summary'],
        caveats: ['No metrics were fabricated for an invalid zone number.'],
        tools_called: ['get_zone_summary'],
        refused: true,
      };
    }
    const z = exec.result.zone as CopilotZoneRecord;
    return {
      title: `Zone ${z.zone} Summary`,
      summary: `Zone ${z.zone} projects **${z.activeHarvestTonnes} t** harvest at **${z.yieldPerHaTonnes} t/ha** (${z.status ?? 'Active'}).`,
      bullets: [
        `Avg Survival: ${z.avgSurvivalPct ?? 'n/a'}% · Avg Marketable Fruits: ${z.avgMktFruits ?? 'n/a'}/plant`,
        `Idle Reserve Blocks: ${z.idleBlocks ?? 0} · Gross Revenue: ${fmtUsd(z.grossRevenueUsd)}`,
      ],
      citations: ['tool:get_zone_summary', 'live:zones'],
      caveats:
        z.zone === 1 || z.zone === 2
          ? ['Zones Z01–Z02 lack 60-DAT local target samples in model_card.json.']
          : [],
      tools_called: ['get_zone_summary'],
      refused: false,
    };
  }

  // Model card / LOZO / WorldVeg / R² / Leakage / Ablation
  if (
    q.includes('model') ||
    q.includes('lozo') ||
    q.includes('r²') ||
    q.includes('r2') ||
    q.includes('mae') ||
    q.includes('worldveg') ||
    q.includes('extra trees') ||
    q.includes('ablation') ||
    q.includes('planting_doy') ||
    q.includes('leakage') ||
    q.includes('caveat') ||
    q.includes('reality') ||
    q.includes('honest') ||
    q.includes('coverage')
  ) {
    const mc = executeCopilotTool('get_model_metrics', {}, ctx);
    const s8 = executeCopilotTool('get_stage8_status', {}, ctx);
    return {
      title: 'Model Card — Local LOZO CV vs External Benchmarks',
      summary: `Local leak-free LOZO ExtraTrees (${mc.result.local_obs_60dat} samples, Z3–Z10) achieves **R² = ${mc.result.local_lozo_r2}** and **MAE = ${mc.result.local_lozo_mae} fruits/plant**, compared with naive median MAE **${mc.result.naive_median_mae}** and mean MAE **${mc.result.naive_mean_mae}**.`,
      bullets: [
        `Conformal P10–P90 empirical coverage: **${mc.result.empirical_p10_p90_coverage_pct}%** (target 80%).`,
        `Shortcut-feature ablation (+planting_doy): **R² = ${mc.result.ablation_with_doy_r2}**, MAE **${mc.result.ablation_with_doy_mae}** (excluded from primary model).`,
        `External WorldVeg benchmarks (not reproduced here): M1 R²=${mc.result.external_model1_pod_weight_r2}, M2 R²=${mc.result.external_model2_early_fruits_r2}, M3 Test R²=${mc.result.external_model3_extra_trees_test_r2}, MAE ${mc.result.external_model3_mae_kg_ha} kg/ha.`,
        `Stage 8 verification: **${s8.result.weighed_count}/${s8.result.total_planted}** blocks weighed (${s8.result.retraining_readiness_pct}% toward 30-block retraining gate).`,
      ],
      citations: ['tool:get_model_metrics', 'tool:get_stage8_status', 'artifact:model_card.json'],
      caveats: [
        String(mc.result.external_provenance_label),
        `Zones missing local 60-DAT target samples: ${(mc.result.zones_missing_target as number[]).join(', ')}.`,
      ],
      tools_called: ['get_model_metrics', 'get_stage8_status'],
      refused: false,
    };
  }

  // Stage 8 harvest verification
  if (
    q.includes('stage 8') ||
    q.includes('weigh') ||
    q.includes('retrain') ||
    q.includes('calibration') ||
    q.includes('actual harvest')
  ) {
    const s8 = executeCopilotTool('get_stage8_status', {}, ctx);
    const est = executeCopilotTool('get_estate_truth', {}, ctx);
    const weighed = Number(s8.result.weighed_count);
    return {
      title: 'Stage 8 Harvest Verification Status',
      summary: `**${weighed} / ${s8.result.total_planted}** planted blocks are weighed (${s8.result.retraining_readiness_pct}% toward the 30-block local retraining gate).`,
      bullets:
        weighed === 0
          ? [
              `All ${est.result.planted_blocks} planted blocks (${est.result.planted_area_ha} ha) currently carry pre-harvest forecasts.`,
              `Reconciled P50 stands at **${est.result.reconciled_p50_tonnes} t** (${est.result.reconciled_p10_tonnes}–${est.result.reconciled_p90_tonnes} t).`,
              'Log packhouse weights in Stage 8 Harvest Tracker (offline-first IndexedDB) to activate Empirical Bayes shrinkage.',
            ]
          : [
              `Empirical MAE: **${s8.result.mae_kg_ha ?? 'n/a'} kg/ha** · Bias: **${s8.result.bias_kg_ha ?? 'n/a'} kg/ha**.`,
              `Within ±15% hit rate: **${s8.result.within_15_pct_rate ?? 'n/a'}%** · P10–P90 coverage: **${s8.result.band_coverage_pct ?? 'n/a'}%**.`,
            ],
      citations: ['tool:get_stage8_status', 'tool:get_estate_truth', 'live:stage8'],
      caveats: weighed < 30 ? ['Local bias correction remains conservative below 30 weighed blocks.'] : [],
      tools_called: ['get_stage8_status', 'get_estate_truth'],
      refused: false,
    };
  }

  // Data trust / QA/QC / duplicates / anomalies / hash
  if (
    q.includes('qa/qc') ||
    q.includes('qaqc') ||
    q.includes('anomal') ||
    q.includes('duplicate') ||
    q.includes('completeness') ||
    q.includes('data trust') ||
    q.includes('audit log') ||
    q.includes('2%') ||
    (q.includes('hash') && !q.includes('truth.json'))
  ) {
    const dt = executeCopilotTool('get_data_trust_summary', {}, ctx);
    return {
      title: 'Data Trust, QA/QC & Audit Summary',
      summary: `Canonical dataset hash **${dt.result.data_hash}** achieved **${dt.result.post_clean_completeness_pct}%** post-clean completeness with **${dt.result.duplicate_records} duplicates** across ${dt.result.raw_rows_scanned} raw rows (${Number(dt.result.raw_cells_scanned).toLocaleString('en-US')} cells).`,
      bullets: [
        `Anomalies repaired: **${Number(dt.result.anomalies_repaired).toLocaleString('en-US')}** across **${dt.result.rules_count}** deterministic QA/QC rules.`,
        `Per-rule >2% elevated alerts: **${dt.result.elevated_rules_gt_2pct ?? 'tracked in Data Trust tab'}**.`,
        `Append-only override audit log entries: **${dt.result.override_audit_entries}** · Pipeline runs tracked: **${dt.result.pipeline_runs}**.`,
      ],
      citations: ['tool:get_data_trust_summary', 'artifact:truth.json'],
      caveats: ['Audit log entries persist across baseline resets.'],
      tools_called: ['get_data_trust_summary'],
      refused: false,
    };
  }

  // Soil / Fertilizer / Weather / Pest (checked before cashflow so "soil OPEX savings" hits soil tool)
  if (
    q.includes('soil') ||
    q.includes('weather') ||
    q.includes('rain') ||
    q.includes('pest') ||
    q.includes('fungal') ||
    q.includes('ph') ||
    q.includes('lime') ||
    q.includes('fertilizer') ||
    q.includes('dssa')
  ) {
    const sw = executeCopilotTool('get_soil_and_weather', {}, ctx);
    const w = ctx.weather;
    return {
      title: 'Soil Chemistry & Live Weather Advisory',
      summary: `Soil-adjusted fertilization saves **${sw.result.soil_avoided_tonnes} t** (**-${sw.result.soil_avoided_pct}%**) of dry fertilizer and **${fmtUsd(Number(sw.result.soil_savings_usd))}** in OPEX.`,
      bullets: [
        `SoilGrids Warning: ${sw.result.soilgrids_warning}`,
        ...(sw.result.dssa_lab_summary as string[]).slice(0, 2),
        w
          ? `Weather (${w.locationName ?? 'DNTY'}): ${w.tempC ?? 'n/a'}°C, ${w.humidityPct ?? 'n/a'}% RH, ${w.precipMm ?? 'n/a'} mm rain, harvest risk **${w.harvestRiskLevel ?? 'n/a'} (${w.harvestRiskScore ?? 'n/a'}/100)**.`
          : 'Live Open-Meteo weather snapshot not attached.',
      ],
      citations: ['tool:get_soil_and_weather', 'artifact:truth.json'],
      caveats: ['Verify block-level pH in outer clay zones before omitting lime.'],
      tools_called: ['get_soil_and_weather'],
      refused: false,
    };
  }

  // Cashflow / ROI / Break-even / Stress / Liquidity
  if (
    q.includes('cash') ||
    q.includes('stress') ||
    q.includes('roi') ||
    q.includes('profit') ||
    q.includes('break') ||
    q.includes('liquidity') ||
    q.includes('price') ||
    q.includes('opex') ||
    q.includes('trough') ||
    q.includes('payback')
  ) {
    const cf = executeCopilotTool('get_cashflow_status', {}, ctx);
    const t = ctx.cashflowTotals;
    if (!t) {
      return {
        title: 'Cashflow Status Unavailable',
        summary: 'No live cashflow totals were provided in the current tool context.',
        bullets: [],
        citations: ['tool:get_cashflow_status'],
        caveats: ['Open the Cashflow Stress tab to compute scenario projections.'],
        tools_called: ['get_cashflow_status'],
        refused: false,
      };
    }
    return {
      title: `Cashflow Stress Summary (${cf.result.confidence_band} Band)`,
      summary: `Projected inflow **${fmtUsd(t.cashInflowUsd)}** vs OPEX **${fmtUsd(t.totalOutflowUsd)}** yields **${fmtUsd(t.netCashflowUsd)}** net cashflow (**${t.netMarginPct}%** margin, **${t.roiOnCostPct}%** ROI).`,
      bullets: [
        `Grade-A Price: **$${(ctx.sellingPriceGradeA ?? 0).toFixed(2)}/kg** · Blended realized: **$${t.blendedGrossPriceKg}/kg** vs Break-even **$${t.breakEvenPriceKg}/kg**.`,
        `Working capital trough: **${fmtUsd(t.peakWorkingCapitalDeficitUsd)}** (${t.workingCapitalTroughMonth}) · Min treasury cash: **${fmtUsd(t.minTreasuryCashUsd)}**.`,
        `Payback month: **${t.paybackMonth}** · Yield safety buffer: **${t.yieldSafetyBuffer}×** above **${t.breakEvenYieldTHa} t/ha**.`,
      ],
      citations: ['tool:get_cashflow_status', 'live:cashflow'],
      caveats: ['Scenario projections depend on active stress assumptions and price inputs.'],
      tools_called: ['get_cashflow_status'],
      refused: false,
    };
  }

  // Zones comparison / gap
  if (q.includes('zone') || q.includes('gap') || q.includes('worst') || q.includes('best') || q.includes('underperform')) {
    const zExec = executeCopilotTool('get_zone_summary', {}, ctx);
    const low = (zExec.result.lowest_yield_zones as CopilotZoneRecord[]) ?? [];
    const high = (zExec.result.highest_yield_zones as CopilotZoneRecord[]) ?? [];
    return {
      title: 'Irrigation Zone Yield Comparison (Z01–Z10)',
      summary: `Comparing all ${zExec.result.count} irrigation zones using live estate telemetry.`,
      bullets: [
        ...low.map((z) => `Priority Gap — **Z${String(z.zone).padStart(2, '0')}**: ${z.yieldPerHaTonnes} t/ha (${z.activeHarvestTonnes} t)`),
        ...high.map((z) => `Benchmark Leader — **Z${String(z.zone).padStart(2, '0')}**: ${z.yieldPerHaTonnes} t/ha (${z.activeHarvestTonnes} t)`),
      ],
      citations: ['tool:get_zone_summary', 'live:zones'],
      caveats: ['Zones Z01–Z02 have no 60-DAT target observations in local CV training.'],
      tools_called: ['get_zone_summary'],
      refused: false,
    };
  }

  // Default: Canonical Estate Reconciliation Truth Brief
  const est = executeCopilotTool('get_estate_truth', {}, ctx);
  const s8 = executeCopilotTool('get_stage8_status', {}, ctx);
  return {
    title: 'Red Sky 86 — Canonical Estate Summary',
    summary: `Damnak Troyoeung spans **${est.result.planted_blocks} / ${est.result.mapped_blocks}** planted blocks (**${est.result.planted_area_ha} ha** across ${est.result.zones_count} zones). Reconciled P50 is **${est.result.reconciled_p50_tonnes} t** (**${est.result.reconciled_p10_tonnes}–${est.result.reconciled_p90_tonnes} t**).`,
    bullets: [
      `Local decomposed base: **${est.result.local_method_tonnes_base} t** vs Transfer prior P50: **${est.result.transfer_prior_p50_tonnes} t** (*${est.result.transfer_prior_provenance}* — ${est.result.ratio_local_to_transfer}× ratio).`,
      `Stage 8 weigh-ins: **${s8.result.weighed_count}/${s8.result.total_planted}** planted blocks verified (${s8.result.retraining_readiness_pct}% toward 30-block gate).`,
      `Canonical data hash: **${est.result.data_hash}**.`,
    ],
    citations: ['tool:get_estate_truth', 'tool:get_stage8_status', 'artifact:truth.json'],
    caveats: ['Use Stage 8 packhouse weights to reconcile the spread between local and transfer forecasts.'],
    tools_called: ['get_estate_truth', 'get_stage8_status'],
    refused: false,
  };
}
