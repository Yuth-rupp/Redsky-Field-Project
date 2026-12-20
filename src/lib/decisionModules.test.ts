import { describe, expect, it } from 'vitest';
import type { EnrichedBlock, WeatherFeedState, ZoneMetrics } from '../data/farmTypes';
import {
  buildAllOperationalDecisionModules,
  buildHarvestCapacityPlan,
  buildPestDiseaseRiskAdvice,
} from './decisionModules';

const MOCK_WEATHER: WeatherFeedState = {
  locationName: 'Damnak Troyoeung',
  latitude: 12.185,
  longitude: 104.342,
  source: 'seasonal-fallback',
  loading: false,
  lastFetched: '2026-12-20T00:00:00Z',
  current: {
    tempC: 31.2,
    humidityPct: 82,
    precipMm: 6.5,
    windKmh: 8,
    et0Mm: 4.2,
    harvestRiskScore: 68,
    harvestRiskLevel: 'High',
    fungalAlert: 'Wet canopy risk',
    harvestWindowStatus: 'Caution',
  },
  daily: [
    {
      date: '2026-12-21',
      dayLabel: 'Mon',
      tempMaxC: 32,
      tempMinC: 24,
      precipMm: 10,
      humidityPct: 82,
      et0Mm: 4,
      windKmh: 9,
      riskScore: 68,
      riskLevel: 'High',
      riskReason: 'Heavy rain + high humidity',
    },
  ],
};

const MOCK_ZONES = [
  { zone: 1, category: 'A', avgDat: 65, activeHarvestTonnes: 100 } as ZoneMetrics,
  { zone: 9, category: 'A', avgDat: 85, activeHarvestTonnes: 420 } as ZoneMetrics,
];

const MOCK_BLOCKS = [
  { id: 'A01', effectiveStatus: 'planted', pestRiskLevel: 'High', pestRiskScore: 72 } as EnrichedBlock,
  { id: 'B02', effectiveStatus: 'planted', pestRiskLevel: 'Low', pestRiskScore: 18 } as EnrichedBlock,
];

describe('Operational decision modules', () => {
  it('returns all 4 structured modules with inputs, rule, output, why, and flags', () => {
    const modules = buildAllOperationalDecisionModules({
      zones: MOCK_ZONES,
      blocks: MOCK_BLOCKS,
      weather: MOCK_WEATHER,
      soilSavingsUsd: 26538,
    });
    expect(modules).toHaveLength(4);
    for (const m of modules) {
      expect(m.inputs.length).toBeGreaterThan(5);
      expect(m.rule.length).toBeGreaterThan(5);
      expect(m.output.length).toBeGreaterThan(5);
      expect(m.why.length).toBeGreaterThan(5);
      expect(m.flags.length).toBeGreaterThan(0);
    }
    expect(modules[0].flags.some((f) => f.includes('SoilGrids estimate only'))).toBe(true);
  });

  it('triggers fungal weather flag when RH >= 78% and detects harvest over-capacity', () => {
    const pest = buildPestDiseaseRiskAdvice(MOCK_BLOCKS, MOCK_WEATHER);
    expect(pest.verdict).toBe('Action Required');
    expect(pest.output).toContain('A01');

    const cap = buildHarvestCapacityPlan(MOCK_ZONES, {
      workersAvailable: 10,
      kgPerWorkerPerDay: 80,
      truckCount: 1,
      tonnesPerTruck: 2,
      packhouseLimitTonnesDay: 2,
    });
    expect(cap.verdict).toBe('Watch');
    expect(cap.flags.some((f) => f.includes('Labor short'))).toBe(true);
  });
});
