import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  ForestArtifactSchema,
  ModelCardArtifactSchema,
  checkInputDrift,
  predictForest,
  quantile,
  traverseTree,
  type ForestArtifact,
} from './forest';

describe('Phase 2 JSON forest & model card artifacts', () => {
  const forestPath = path.resolve(process.cwd(), 'public/artifacts/forest_model.json');
  const cardPath = path.resolve(process.cwd(), 'public/artifacts/model_card.json');

  it('validates public/artifacts/forest_model.json against ForestArtifactSchema', () => {
    const raw = JSON.parse(fs.readFileSync(forestPath, 'utf8'));
    const parsed = ForestArtifactSchema.parse(raw);
    expect(parsed.trees.length).toBeGreaterThanOrEqual(10);
    expect(parsed.n_samples).toBe(67);
    expect(parsed.zones_unobserved).toEqual([1, 2]);
    expect(parsed.features).not.toContain('planting_doy');
  });

  it('validates public/artifacts/model_card.json against ModelCardArtifactSchema', () => {
    const raw = JSON.parse(fs.readFileSync(cardPath, 'utf8'));
    const parsed = ModelCardArtifactSchema.parse(raw);
    expect(parsed.data_provenance.worldveg_raw_csv_present).toBe(false);
    expect(parsed.data_provenance.local_actual_harvest_weighed).toBe(0);
    expect(parsed.oof_points).toHaveLength(67);
    expect(parsed.calibration_bins).toHaveLength(4);
    expect(parsed.baseline_comparison.some((r) => r.is_nowcast)).toBe(true);
    expect(parsed.baseline_comparison.some((r) => r.is_baseline)).toBe(true);
  });

  it('predicts deterministically with monotonic P10 <= P50 <= P90 intervals', () => {
    const artifact = ForestArtifactSchema.parse(JSON.parse(fs.readFileSync(forestPath, 'utf8')));
    const medInput: Record<string, number> = {};
    for (const s of artifact.feature_stats) medInput[s.name] = s.median;

    const a = predictForest(artifact, medInput, { zone: 5 });
    const b = predictForest(artifact, medInput, { zone: 5 });

    expect(a).toEqual(b);
    expect(a.p10).toBeLessThanOrEqual(a.p50);
    expect(a.p50).toBeLessThanOrEqual(a.p90);
    expect(a.p10).toBeGreaterThanOrEqual(0);
    expect(a.missingFeatures).toHaveLength(0);
    expect(a.zoneWarning).toBeNull();
  });

  it('flags missing features, OOD inputs, and unobserved zones (Z01/Z02)', () => {
    const artifact = ForestArtifactSchema.parse(JSON.parse(fs.readFileSync(forestPath, 'utf8')));
    const out = predictForest(
      artifact,
      { s2_survival_pct: 10, height_cm_mean: 999 },
      { zone: 1 }
    );

    expect(out.missingFeatures.length).toBe(artifact.features.length - 2);
    expect(out.oodWarnings.some((w) => w.severity === 'outside_range')).toBe(true);
    expect(out.zoneWarning).toContain('Z01');
  });

  it('matches scikit-learn predictions within 1e-6 across all 200 parity samples', () => {
    const forest = ForestArtifactSchema.parse(JSON.parse(fs.readFileSync(forestPath, 'utf8')));
    const parityPath = path.resolve(process.cwd(), 'public/artifacts/models/parity_200.json');
    const parity = JSON.parse(fs.readFileSync(parityPath, 'utf8')) as {
      tolerance: number;
      count: number;
      samples: { input: Record<string, number>; sklearn_pred: number; sklearn_tree_std: number }[];
    };

    expect(parity.count).toBe(200);
    expect(parity.samples).toHaveLength(200);
    let maxDiff = 0;
    for (const s of parity.samples) {
      const pred = predictForest(forest, s.input);
      const diff = Math.abs(pred.rawMean - s.sklearn_pred);
      if (diff > maxDiff) maxDiff = diff;
      expect(diff).toBeLessThan(1e-6);
    }
    expect(maxDiff).toBeLessThan(1e-6);
  });

  it('ships manifest.json, metrics.json, calibration.json, learning_curve.json, and feature_importance.json', () => {
    const artifactsDir = path.resolve(process.cwd(), 'public/artifacts');
    const required = [
      'manifest.json',
      'metrics.json',
      'calibration.json',
      'learning_curve.json',
      'feature_importance.json',
      'models/dnty_et_nodate.json',
      'models/parity_200.json',
    ];
    for (const rel of required) {
      expect(fs.existsSync(path.join(artifactsDir, rel))).toBe(true);
    }
    const manifest = JSON.parse(fs.readFileSync(path.join(artifactsDir, 'manifest.json'), 'utf8'));
    expect(manifest.manifest_hash).toHaveLength(16);
    expect(manifest.worldveg_external_benchmark).toBe(true);

    const lc = JSON.parse(fs.readFileSync(path.join(artifactsDir, 'learning_curve.json'), 'utf8'));
    expect(lc.retraining_threshold_blocks).toBe(30);
    expect(lc.points.length).toBeGreaterThanOrEqual(4);
  });
});

describe('pure forest helpers', () => {
  it('routes split nodes accurately', () => {
    const tree = {
      t: 'split' as const,
      f: 0,
      thr: 10,
      l: { t: 'leaf' as const, v: 4, n: 5 },
      r: { t: 'leaf' as const, v: 20, n: 7 },
    };
    expect(traverseTree(tree, [10])).toBe(4);
    expect(traverseTree(tree, [10.01])).toBe(20);
  });

  it('computes linear-interpolated quantiles and drift warnings', () => {
    expect(quantile([10, 20, 30, 40], 0.5)).toBe(25);
    expect(quantile([10, 20, 30, 40], 0)).toBe(10);
    expect(quantile([10, 20, 30, 40], 1)).toBe(40);

    const tiny: ForestArtifact = {
      schema_version: '1.0.0',
      model_id: 'tiny',
      model_name: 'Tiny',
      target: 'y',
      target_unit: 'u',
      trained_at: '2026-01-01T00:00:00Z',
      data_hash: '0',
      source_file: 'none',
      trainer: 'test',
      n_samples: 10,
      zones_covered: [3],
      zones_unobserved: [1],
      features: ['x'],
      feature_stats: [
        { name: 'x', label: 'X', unit: 'u', min: 1, p05: 2, median: 5, p95: 9, max: 10, non_null_n: 10 },
      ],
      conformal_residuals: {
        q10_signed: -1,
        q50_signed: 0,
        q90_signed: 1,
        nominal_coverage_pct: 80,
        empirical_oof_coverage_pct: 80,
        method: 'test',
      },
      trees: [{ t: 'leaf', v: 5, n: 10 }],
    };
    expect(checkInputDrift(tiny, { x: 1.5 })[0]?.severity).toBe('edge_tail');
    expect(checkInputDrift(tiny, { x: 15 })[0]?.severity).toBe('outside_range');
    expect(checkInputDrift(tiny, { x: 5 })).toHaveLength(0);
  });
});
