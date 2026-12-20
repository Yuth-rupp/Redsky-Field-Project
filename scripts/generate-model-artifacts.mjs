import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const BLOCK_PRED_CSV = path.join(ROOT, 'data/processed/block_predictions.csv');
const CV_METRICS_CSV = path.join(ROOT, 'data/processed/cv_metrics.csv');
const FI_CSV = path.join(ROOT, 'data/processed/feature_importance.csv');
const OUT_DIR = path.join(ROOT, 'public/artifacts');

/**
 * Simple seeded PRNG (Mulberry32) so generated forest artifacts and LOZO splits
 * are 100% deterministic across machines and CI runs.
 */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function parseCsv(filePath) {
  const text = fs.readFileSync(filePath, 'utf8').trim();
  const lines = text.split(/\r?\n/);
  const headers = lines[0].split(',');
  return lines.slice(1).map((line) => {
    const cols = line.split(',');
    const row = {};
    headers.forEach((h, i) => {
      row[h] = cols[i] ?? '';
    });
    return row;
  });
}

function toNum(v) {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function round(v, d = 3) {
  const p = 10 ** d;
  return Math.round(v * p) / p;
}

function quantile(arr, q) {
  if (arr.length === 0) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const pos = (s.length - 1) * Math.min(1, Math.max(0, q));
  const lo = Math.floor(pos);
  const frac = pos - lo;
  return s[lo + 1] !== undefined ? s[lo] + frac * (s[lo + 1] - s[lo]) : s[lo];
}

function mean(arr) {
  return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
}

function computeMetrics(yTrue, yPred) {
  const n = yTrue.length;
  const yMean = mean(yTrue);
  let ssRes = 0;
  let ssTot = 0;
  let absErr = 0;
  for (let i = 0; i < n; i++) {
    const err = yTrue[i] - yPred[i];
    ssRes += err * err;
    ssTot += (yTrue[i] - yMean) ** 2;
    absErr += Math.abs(err);
  }
  const mae = absErr / n;
  const rmse = Math.sqrt(ssRes / n);
  const r2 = ssTot > 0 ? 1 - ssRes / ssTot : 0;
  return { r2: round(r2, 3), mae: round(mae, 2), rmse: round(rmse, 2) };
}

/**
 * Pure JS Extra-Trees regression node builder:
 * draws random feature subsets & random split thresholds between [min, max],
 * picks the split maximizing variance reduction.
 */
function buildExtraTree(X, y, indices, rng, depth, maxDepth, minLeaf, nFeatTry) {
  const n = indices.length;
  let sum = 0;
  for (const idx of indices) sum += y[idx];
  const nodeMean = sum / n;

  if (depth >= maxDepth || n <= minLeaf * 2) {
    return { t: 'leaf', v: round(nodeMean, 4), n };
  }

  // Total variance proxy
  let totalSq = 0;
  for (const idx of indices) {
    const d = y[idx] - nodeMean;
    totalSq += d * d;
  }
  if (totalSq < 1e-6) {
    return { t: 'leaf', v: round(nodeMean, 4), n };
  }

  const nCols = X[0].length;
  const colPool = Array.from({ length: nCols }, (_, i) => i);
  // Fisher-Yates partial shuffle for random feature subset
  for (let i = colPool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [colPool[i], colPool[j]] = [colPool[j], colPool[i]];
  }
  const chosen = colPool.slice(0, Math.min(nFeatTry, nCols));

  let bestGain = 0;
  let bestSplit = null;

  for (const f of chosen) {
    let fMin = Infinity;
    let fMax = -Infinity;
    for (const idx of indices) {
      const val = X[idx][f];
      if (val < fMin) fMin = val;
      if (val > fMax) fMax = val;
    }
    if (fMax - fMin < 1e-9) continue;

    // ExtraTrees draws random cut threshold uniformly in (min, max)
    const thr = fMin + rng() * (fMax - fMin);
    const left = [];
    const right = [];
    let lSum = 0;
    let rSum = 0;
    for (const idx of indices) {
      if (X[idx][f] <= thr) {
        left.push(idx);
        lSum += y[idx];
      } else {
        right.push(idx);
        rSum += y[idx];
      }
    }
    if (left.length < minLeaf || right.length < minLeaf) continue;

    const lMean = lSum / left.length;
    const rMean = rSum / right.length;
    let lSq = 0;
    let rSq = 0;
    for (const idx of left) {
      const d = y[idx] - lMean;
      lSq += d * d;
    }
    for (const idx of right) {
      const d = y[idx] - rMean;
      rSq += d * d;
    }
    const gain = totalSq - (lSq + rSq);
    if (gain > bestGain) {
      bestGain = gain;
      bestSplit = { f, thr, left, right };
    }
  }

  if (!bestSplit) {
    return { t: 'leaf', v: round(nodeMean, 4), n };
  }

  return {
    t: 'split',
    f: bestSplit.f,
    thr: round(bestSplit.thr, 4),
    l: buildExtraTree(X, y, bestSplit.left, rng, depth + 1, maxDepth, minLeaf, nFeatTry),
    r: buildExtraTree(X, y, bestSplit.right, rng, depth + 1, maxDepth, minLeaf, nFeatTry),
  };
}

function predictTree(node, vec) {
  let cur = node;
  while (cur.t === 'split') {
    cur = vec[cur.f] <= cur.thr ? cur.l : cur.r;
  }
  return cur.v;
}

function fitForest(X, y, opts) {
  const rng = mulberry32(opts.seed);
  const allIdx = Array.from({ length: X.length }, (_, i) => i);
  const trees = [];
  for (let t = 0; t < opts.nTrees; t++) {
    trees.push(
      buildExtraTree(X, y, allIdx, rng, 0, opts.maxDepth, opts.minLeaf, opts.nFeatTry)
    );
  }
  return trees;
}

function predictEnsemble(trees, vec) {
  let s = 0;
  for (const tr of trees) s += predictTree(tr, vec);
  return s / trees.length;
}

function computeMatrixAndStats(rows, featureSpecs) {
  const stats = featureSpecs.map((spec) => {
    const vals = rows.map((r) => toNum(r[spec.name])).filter((v) => v !== null);
    return {
      name: spec.name,
      label: spec.label,
      unit: spec.unit,
      min: round(Math.min(...vals), 3),
      p05: round(quantile(vals, 0.05), 3),
      median: round(quantile(vals, 0.5), 3),
      p95: round(quantile(vals, 0.95), 3),
      max: round(Math.max(...vals), 3),
      non_null_n: vals.length,
    };
  });

  const X = rows.map((r) =>
    featureSpecs.map((spec, idx) => {
      const v = toNum(r[spec.name]);
      return v === null ? stats[idx].median : v;
    })
  );
  return { X, stats };
}

function runLozoCv(rows, X, y, opts) {
  const zones = [...new Set(rows.map((r) => Number(r.zone)))].sort((a, b) => a - b);
  const oofPred = new Array(rows.length).fill(0);
  const oofGlobalMean = new Array(rows.length).fill(0);
  const oofGlobalMedian = new Array(rows.length).fill(0);

  for (const holdZone of zones) {
    const trX = [];
    const trY = [];
    const teIdx = [];
    rows.forEach((r, i) => {
      if (Number(r.zone) === holdZone) teIdx.push(i);
      else {
        trX.push(X[i]);
        trY.push(y[i]);
      }
    });

    const gMean = mean(trY);
    const gMed = quantile(trY, 0.5);
    const trees = fitForest(trX, trY, { ...opts, seed: opts.seed + holdZone * 97 });

    for (const i of teIdx) {
      oofPred[i] = predictEnsemble(trees, X[i]);
      oofGlobalMean[i] = gMean;
      oofGlobalMedian[i] = gMed;
    }
  }
  return { oofPred, oofGlobalMean, oofGlobalMedian };
}

const rawPredHash = crypto
  .createHash('sha256')
  .update(fs.readFileSync(BLOCK_PRED_CSV))
  .update(fs.readFileSync(CV_METRICS_CSV))
  .update(fs.readFileSync(FI_CSV))
  .digest('hex')
  .slice(0, 16);

const allRows = parseCsv(BLOCK_PRED_CSV);
const obs60 = allRows.filter((r) => toNum(r.mkt_fruits_per_plant) !== null);
const obs75 = allRows.filter((r) => toNum(r.mkt_yield_vol_cm3_per_plant) !== null);
const obsActual = allRows.filter((r) => {
  const v = toNum(r.cumulative_harvest_kg);
  return v !== null && v > 0;
});

const zonesCovered = [...new Set(obs60.map((r) => Number(r.zone)))].sort((a, b) => a - b);
const zonesUnobserved = Array.from({ length: 10 }, (_, i) => i + 1).filter(
  (z) => !zonesCovered.includes(z)
);

const AGRONOMIC_FEATURES = [
  { name: 's2_survival_pct', label: '7-DAT Survival Rate', unit: '%' },
  { name: 'vigor_score_mean', label: '30-DAT Vigor Score', unit: '1–5' },
  { name: 'height_cm_mean', label: '30-DAT Plant Height', unit: 'cm' },
  { name: 'canopy_avg_cm_mean', label: '30-DAT Canopy Spread', unit: 'cm' },
  { name: 'branches_mean', label: 'Primary Branches', unit: 'count' },
  { name: 'flowers_per_plant_mean', label: 'Flowers / Plant', unit: 'count' },
  { name: 'plants_flowering_pct', label: 'Flowering Blocks Share', unit: '%' },
];

const ABLATION_FEATURES = [
  ...AGRONOMIC_FEATURES,
  { name: 'planting_doy', label: 'Planting Day-of-Year', unit: 'DOY' },
];

const y = obs60.map((r) => Number(r.mkt_fruits_per_plant));

const mainPrep = computeMatrixAndStats(obs60, AGRONOMIC_FEATURES);
const ablPrep = computeMatrixAndStats(obs60, ABLATION_FEATURES);

const forestOpts = { nTrees: 40, maxDepth: 5, minLeaf: 3, nFeatTry: 4, seed: 2026042 };
const mainCv = runLozoCv(obs60, mainPrep.X, y, forestOpts);
const ablCv = runLozoCv(obs60, ablPrep.X, y, { ...forestOpts, seed: 2026099 });

const metricsMain = computeMetrics(y, mainCv.oofPred);
const metricsAbl = computeMetrics(y, ablCv.oofPred);
const metricsMean = computeMetrics(y, mainCv.oofGlobalMean);
const metricsMedian = computeMetrics(y, mainCv.oofGlobalMedian);

// Signed residuals: actual - predicted (positive means model under-predicted)
const residuals = y.map((yt, i) => yt - mainCv.oofPred[i]);
const q10Signed = round(quantile(residuals, 0.1), 3);
const q50Signed = round(quantile(residuals, 0.5), 3);
const q90Signed = round(quantile(residuals, 0.9), 3);

const oofPoints = obs60.map((r, i) => {
  const pred = round(mainCv.oofPred[i], 2);
  const p10 = round(Math.max(0, pred + q10Signed), 2);
  const p90 = round(Math.max(pred, pred + q90Signed), 2);
  const actual = round(y[i], 2);
  const covered = actual >= p10 && actual <= p90;
  return {
    block_id: r.block_id,
    zone: Number(r.zone),
    actual,
    predicted: pred,
    p10,
    p90,
    residual: round(actual - pred, 2),
    covered,
  };
});

const empiricalCoveragePct = round(
  (oofPoints.filter((p) => p.covered).length / oofPoints.length) * 100,
  1
);

// Calibration bins (quartiles of predicted value)
const sortedByPred = [...oofPoints].sort((a, b) => a.predicted - b.predicted);
const nBins = 4;
const calibrationBins = [];
for (let b = 0; b < nBins; b++) {
  const start = Math.floor((b * sortedByPred.length) / nBins);
  const end = Math.floor(((b + 1) * sortedByPred.length) / nBins);
  const slice = sortedByPred.slice(start, end);
  const pMean = mean(slice.map((s) => s.predicted));
  const aMean = mean(slice.map((s) => s.actual));
  calibrationBins.push({
    bin_label: `Q${b + 1} (${slice[0].predicted.toFixed(1)}–${slice[slice.length - 1].predicted.toFixed(1)})`,
    n: slice.length,
    pred_mean: round(pMean, 2),
    actual_mean: round(aMean, 2),
    abs_bias: round(aMean - pMean, 2),
  });
}

// Fit final full-sample forest for in-browser inference
const finalTrees = fitForest(mainPrep.X, y, forestOpts);

const fiRows = parseCsv(FI_CSV);
const catBDoy = fiRows.find((r) => r.Category === 'Category_B' && r.Feature === 'planting_doy');
const shortcutImpPct = catBDoy ? Number(catBDoy.Importance_Pct) : 0;

// Local reproduced CV metrics (distinguishing early forecasts from mid-season nowcasts)
const cvRows = parseCsv(CV_METRICS_CSV);
const baselineComparison = [
  {
    id: 'baseline_mean',
    label: 'Naive Global Mean',
    family: 'Dummy Baseline',
    validation_scheme: 'LOZO GroupKFold (Z3–Z10)',
    n_samples: obs60.length,
    r2: metricsMean.r2,
    mae: metricsMean.mae,
    rmse: metricsMean.rmse,
    unit: 'fruits/plant',
    is_baseline: true,
    is_nowcast: false,
    external_benchmark: false,
    note: 'Predicts training-fold mean fruit count ignoring all plant traits.',
  },
  {
    id: 'baseline_median',
    label: 'Naive Global Median',
    family: 'Dummy Baseline',
    validation_scheme: 'LOZO GroupKFold (Z3–Z10)',
    n_samples: obs60.length,
    r2: metricsMedian.r2,
    mae: metricsMedian.mae,
    rmse: metricsMedian.rmse,
    unit: 'fruits/plant',
    is_baseline: true,
    is_nowcast: false,
    external_benchmark: false,
    note: 'Predicts training-fold median fruit count ignoring all plant traits.',
  },
  {
    id: 'et_nodate_lozo',
    label: 'ExtraTrees (No Date Shortcut)',
    family: 'JSON Forest (Browser-Active)',
    validation_scheme: 'LOZO GroupKFold (Z3–Z10)',
    n_samples: obs60.length,
    r2: metricsMain.r2,
    mae: metricsMain.mae,
    rmse: metricsMain.rmse,
    unit: 'fruits/plant',
    is_baseline: false,
    is_nowcast: false,
    external_benchmark: false,
    note: 'Leak-free agronomic features only (excludes planting_doy). Active in browser sandbox.',
  },
  {
    id: 'et_with_doy_ablation',
    label: 'ExtraTrees (+ planting_doy Ablation)',
    family: 'Shortcut-Feature Check',
    validation_scheme: 'LOZO GroupKFold (Z3–Z10)',
    n_samples: obs60.length,
    r2: metricsAbl.r2,
    mae: metricsAbl.mae,
    rmse: metricsAbl.rmse,
    unit: 'fruits/plant',
    is_baseline: false,
    is_nowcast: false,
    external_benchmark: false,
    note: 'Includes planting_doy to test how cohort date drives variance across zones.',
  },
  ...cvRows.map((row, idx) => {
    const isNowcast = row.Model_Horizon.startsWith('H3');
    return {
      id: `repo_cv_${idx}`,
      label: `${row.Category.replace('_', ' ')} · ${row.Model_Horizon.split(' ')[0]} ${isNowcast ? 'Nowcast' : 'Forecast'}`,
      family: row.Algorithm,
      validation_scheme: 'Legacy 5-Fold KFold (cv_metrics.csv)',
      n_samples: Number(row.n_Blocks),
      r2: round(Number(row.CV_R2), 3),
      mae: round(Number(row.CV_MAE), 2),
      rmse: round(Number(row.CV_RMSE), 2),
      unit: row.Unit,
      is_baseline: false,
      is_nowcast: isNowcast,
      external_benchmark: false,
      note: isNowcast
        ? 'Uses observed 60-DAT fruit counts (mid-season nowcast — NOT an early forecast).'
        : 'Legacy random KFold including planting_doy; reproduced from data/processed/cv_metrics.csv.',
    };
  }),
];

const maeLiftVsMeanPct =
  metricsMean.mae > 0 ? round(((metricsMean.mae - metricsMain.mae) / metricsMean.mae) * 100, 1) : 0;

const generatedAt = new Date().toISOString();

const forestArtifact = {
  schema_version: '1.0.0',
  model_id: 'dnty_mkt_fruits_et_nodate_v1',
  model_name: 'DNTY Agronomic ExtraTrees (No Date Shortcut)',
  target: 'mkt_fruits_per_plant',
  target_unit: 'fruits/plant',
  trained_at: generatedAt,
  data_hash: rawPredHash,
  source_file: 'data/processed/block_predictions.csv',
  trainer: 'scripts/generate-model-artifacts.mjs (deterministic ExtraTrees, seed=2026042)',
  n_samples: obs60.length,
  zones_covered: zonesCovered,
  zones_unobserved: zonesUnobserved,
  features: AGRONOMIC_FEATURES.map((f) => f.name),
  feature_stats: mainPrep.stats,
  conformal_residuals: {
    q10_signed: q10Signed,
    q50_signed: q50Signed,
    q90_signed: q90Signed,
    nominal_coverage_pct: 80.0,
    empirical_oof_coverage_pct: empiricalCoveragePct,
    method: 'Leave-One-Zone-Out (LOZO) signed residual empirical quantiles',
  },
  trees: finalTrees,
};

const modelCardArtifact = {
  schema_version: '1.0.0',
  generated_at: generatedAt,
  data_hash: rawPredHash,
  model_id: forestArtifact.model_id,
  title: 'DNTY 60-DAT Marketable Fruit Count Model Card',
  target: 'mkt_fruits_per_plant (fruits/plant at 60 DAT)',
  intended_use:
    'In-browser pre-harvest fruit-set diagnostics and uncertainty communication across Red Sky 86 blocks using non-date early agronomic scouting traits.',
  out_of_scope: [
    'Final packhouse tonnage guarantee (0 / 98 planted blocks have actual Stage 8 scale weights).',
    'Unobserved early zones (Z01, Z02) without local 60-DAT calibration samples.',
    'Reproducing external WorldVeg trial metrics (raw WorldVeg CSVs are not present in this repository).',
  ],
  data_provenance: {
    local_training_file: 'data/processed/block_predictions.csv',
    local_obs_60dat: obs60.length,
    local_obs_75dat: obs75.length,
    local_actual_harvest_weighed: obsActual.length,
    zones_covered: zonesCovered,
    zones_missing_target: zonesUnobserved,
    worldveg_raw_csv_present: false,
  },
  leakage_audit: {
    legacy_cv_issue:
      'Legacy src/pipeline/yield_model.py used random KFold(shuffle=True) across blocks within the same zone, risking spatial correlation leakage.',
    shortcut_feature: 'planting_doy',
    shortcut_importance_cat_b_pct: shortcutImpPct,
    remediation:
      'New offline ml/train_models.py and browser JSON forest enforce Leave-One-Zone-Out GroupKFold and exclude planting_doy from the primary agronomic model.',
  },
  primary_metrics: {
    r2_lozo: metricsMain.r2,
    mae_lozo: metricsMain.mae,
    rmse_lozo: metricsMain.rmse,
    mae_lift_vs_mean_pct: maeLiftVsMeanPct,
    empirical_p10_p90_coverage_pct: empiricalCoveragePct,
    r2_with_doy_ablation: metricsAbl.r2,
    mae_with_doy_ablation: metricsAbl.mae,
    mae_global_mean_baseline: metricsMean.mae,
    mae_median_baseline: metricsMedian.mae,
  },
  baseline_comparison: baselineComparison,
  calibration_bins: calibrationBins,
  oof_points: oofPoints,
  external_reference_note:
    'External WorldVeg metrics referenced in legacy docs are NOT reproduced here because raw WorldVeg CSV files are absent from this repository.',
  offline_repro_command: 'python3 ml/train_models.py && python3 ml/export_forest_json.py',
};

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(path.join(OUT_DIR, 'forest_model.json'), JSON.stringify(forestArtifact));
fs.writeFileSync(path.join(OUT_DIR, 'model_card.json'), JSON.stringify(modelCardArtifact, null, 2));

console.log(
  [
    `Generated public/artifacts/forest_model.json & model_card.json`,
    `data_hash: ${rawPredHash} | n=${obs60.length} (zones ${zonesCovered.join(',')})`,
    `LOZO No-Date ET: R²=${metricsMain.r2} MAE=${metricsMain.mae} RMSE=${metricsMain.rmse} (vs Mean MAE=${metricsMean.mae}, lift=${maeLiftVsMeanPct}%)`,
    `LOZO +planting_doy ablation: R²=${metricsAbl.r2} MAE=${metricsAbl.mae}`,
    `Conformal P10–P90 signed residuals: [${q10Signed}, +${q90Signed}] | OOF coverage=${empiricalCoveragePct}%`,
  ].join('\n  ')
);
