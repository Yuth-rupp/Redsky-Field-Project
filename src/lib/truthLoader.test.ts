import { describe, expect, it } from 'vitest';
import {
  BUNDLED_CALIBRATION,
  BUNDLED_FEATURE_IMPORTANCE,
  BUNDLED_LEARNING_CURVE,
  BUNDLED_MANIFEST,
  BUNDLED_METRICS,
} from './mlArtifactsLoader';
import {
  formatAreaHa,
  formatNumber,
  formatTonnes,
  formatTonnesInt,
  formatUsd,
  INITIAL_TRUTH,
} from './truthLoader';

describe('truthLoader & mlArtifactsLoader', () => {
  it('formats area, tonnes, USD, and numbers consistently', () => {
    expect(formatAreaHa(86.7256)).toBe('86.73 ha');
    expect(formatTonnes(917.24)).toBe('917.2 t');
    expect(formatTonnesInt(917.6)).toBe('918 t');
    expect(formatUsd(232855)).toBe('$232,855');
    expect(formatUsd(-179642)).toBe('-$179,642');
    expect(formatNumber(1234.56, 1)).toBe('1,234.6');
    expect(INITIAL_TRUTH.farm.planted_blocks).toBe(98);
  });

  it('exposes validated bundled Phase 2 ML artifacts', () => {
    expect(BUNDLED_CALIBRATION.conformal_residuals.nominal_coverage_pct).toBe(80);
    expect(BUNDLED_CALIBRATION.zone_coverage.length).toBeGreaterThanOrEqual(8);
    expect(BUNDLED_FEATURE_IMPORTANCE.shortcut_feature).toBe('planting_doy');
    expect(BUNDLED_LEARNING_CURVE.retraining_threshold_blocks).toBe(30);
    expect(BUNDLED_MANIFEST.manifest_hash.length).toBeGreaterThan(0);
    expect(BUNDLED_METRICS.n_samples).toBe(67);
  });
});
