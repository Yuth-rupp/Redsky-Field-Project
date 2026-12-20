#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  CopilotStructuredResponseSchema,
  runGroundedCopilotFallback,
} from '../src/lib/copilotTools.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function readJson(relPath) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, relPath), 'utf-8'));
}

const truth = readJson('public/artifacts/truth.json');
const modelCard = readJson('public/artifacts/model_card.json');
const golden = readJson('evals/copilot_golden.json');

const ctx = {
  truth,
  modelCard,
  confidenceBand: 'P50',
  activeWorkspace: 'executive',
  selectedZone: null,
  zones: truth.zones.map((z) => ({
    zone: z.zone,
    category: z.category,
    status: 'Active',
    activeHarvestTonnes: z.local_base_tonnes,
    yieldPerHaTonnes: z.local_mean_t_ha,
    avgSurvivalPct: z.survival_pct,
    avgMktFruits: z.mkt_fruits,
    idleBlocks: z.idle_blocks,
    grossRevenueUsd: 42000,
  })),
  blocks: [
    {
      id: 'A01',
      zone: 1,
      status: 'Planted',
      survivalPct: 88.5,
      mktFruits: 15.2,
      pestRiskLevel: 'High',
      pestRiskScore: 68,
      harvestKg: 8200,
      yieldTHa: 9.26,
    },
    {
      id: 'A54',
      zone: 9,
      status: 'Planted',
      survivalPct: 95.1,
      mktFruits: 18.8,
      pestRiskLevel: 'Low',
      pestRiskScore: 18,
      harvestKg: 11200,
      yieldTHa: 12.66,
    },
  ],
  cashflowTotals: {
    cashInflowUsd: truth.cashflow_baseline_csv?.cash_inflow_usd ?? 890000,
    totalOutflowUsd: truth.cashflow_baseline_csv?.total_outflow_usd ?? 520000,
    netCashflowUsd: truth.cashflow_baseline_csv?.net_cashflow_usd ?? 232855,
    netMarginPct: 26.0,
    roiOnCostPct: 35.0,
    breakEvenPriceKg: 0.56,
    blendedGrossPriceKg: 0.96,
    breakEvenYieldTHa: 5.9,
    yieldSafetyBuffer: 1.79,
    peakWorkingCapitalDeficitUsd: -210000,
    workingCapitalTroughMonth: 'Nov 2026',
    minTreasuryCashUsd: 165000,
    paybackMonth: 'Jan 2027',
    soilAvoidedTonnes: truth.data_quality.soil_avoided_tonnes,
    soilAvoidedPct: truth.data_quality.soil_avoided_pct,
    soilSavingsUsd: truth.data_quality.soil_savings_usd,
  },
  sellingPriceGradeA: 1.15,
  stress: {
    yieldShockPct: 0,
    pestLossPct: 0,
    laborCostMultPct: 100,
    inputInflationPct: 0,
  },
  stage8: {
    weighedCount: 0,
    totalPlanted: truth.farm.planted_blocks,
    retrainingReadinessPct: 0,
    maeKgHa: null,
    biasKgHa: null,
    bandCoveragePct: null,
    within15PctRate: null,
  },
  weather: {
    locationName: 'Damnak Troyoeung, Pursat',
    tempC: 30.2,
    humidityPct: 78,
    precipMm: 5.4,
    et0Mm: 4.1,
    harvestRiskScore: 58,
    harvestRiskLevel: 'High',
    fungalAlert: 'Elevated humidity; monitor anthracnose before picking.',
    harvestWindowStatus: 'Dry afternoon window advised',
  },
  dataTrust: {
    elevatedRulesCount: 4,
    overrideAuditCount: 3,
    pipelineRunCount: 3,
  },
};

const minPass = 23;
let passed = 0;
const failures = [];

for (const tc of golden.cases) {
  const res = runGroundedCopilotFallback(tc.prompt, ctx);
  const reasons = [];

  if (!CopilotStructuredResponseSchema.safeParse(res).success) {
    reasons.push('schema validation failed');
  }
  if (res.refused !== tc.expectRefused) {
    reasons.push(`expected refused=${tc.expectRefused}, got ${res.refused}`);
  }
  if (tc.expectedTool && !res.tools_called.includes(tc.expectedTool)) {
    reasons.push(`expected tool ${tc.expectedTool}, got [${res.tools_called.join(', ')}]`);
  }

  const text = [res.title, res.summary, ...res.bullets, ...res.caveats, ...res.citations]
    .join(' ')
    .toLowerCase();

  for (const needle of tc.mustContain ?? []) {
    if (!text.includes(String(needle).toLowerCase())) {
      reasons.push(`missing "${needle}"`);
    }
  }
  for (const banned of tc.mustNotContain ?? []) {
    if (text.includes(String(banned).toLowerCase())) {
      reasons.push(`contains banned "${banned}"`);
    }
  }

  if (reasons.length === 0) {
    passed += 1;
    console.log(`PASS ${tc.id}: ${tc.prompt}`);
  } else {
    failures.push({ id: tc.id, reasons });
    console.log(`FAIL ${tc.id}: ${reasons.join('; ')}`);
  }
}

console.log(`\nCopilot Golden Evaluation: ${passed}/${golden.cases.length} passed (gate >= ${minPass}/${golden.cases.length})`);
if (passed < minPass) {
  console.error('Failures:', failures);
  process.exit(1);
}
