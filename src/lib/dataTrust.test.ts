import { describe, expect, it } from 'vitest';
import {
  DATA_TRUST_RUN_A,
  DATA_TRUST_RUN_B,
  DATA_TRUST_RUN_C,
  DATA_TRUST_TEST_BLOCKS,
  DATA_TRUST_TEST_CELLS,
} from '../data/fixtures/phase1Fixtures';
import {
  computeRunDiff,
  createAuditEntry,
  evaluateRuleAnomalyRates,
  validateImportBatchWithZod,
} from './dataTrust';

describe('Data Trust & Lineage engine', () => {
  it('validates field import rows with Zod, handles malformed rows, and provides fix hints', () => {
    const res = validateImportBatchWithZod([
      {
        blockId: 'A01',
        date: '2026-10-12',
        survivalPct: 92,
        pestPct: 18,
        actualHarvestKg: 4200,
      },
      {
        blockId: 'A01', // duplicate
        date: '2026-10-13',
        survivalPct: 90,
      },
      {
        blockId: 'BAD-99',
        date: '10/13/2026',
        survivalPct: 145, // invalid > 100
      },
      null as unknown as Record<string, unknown>,
    ]);

    expect(res.totalRows).toBe(4);
    expect(res.validRows.length).toBe(2);
    expect(res.rejectedRows.length).toBe(2);
    expect(res.rejectedRows[0].fixHints.length).toBeGreaterThanOrEqual(2);
    expect(res.rejectedRows[0].fixHints.some((h) => h.includes('A01–B57'))).toBe(true);
    expect(res.rejectedRows[1].fixHints.some((h) => h.includes('header row'))).toBe(true);
    expect(res.duplicateBlockIds).toEqual(['A01']);
    expect(res.schemaPassPct).toBeCloseTo(50.0, 1);
  });

  it('flags QA/QC rules exceeding 2% of total cells or blocks as highImpact', () => {
    const evals = evaluateRuleAnomalyRates(
      [
        {
          code: 'R1',
          plainTitle: 'Date shift',
          severity: 'HIGH',
          affectedCells: 1200,
          affectedBlocks: 40,
          beforeExample: '1900-03-16',
          afterExample: '2026-09-17',
        },
        { code: 'R2', plainTitle: 'Rare typo', severity: 'LOW', affectedCells: 2, affectedBlocks: 1 },
      ],
      DATA_TRUST_TEST_CELLS,
      DATA_TRUST_TEST_BLOCKS
    );

    expect(evals[0].elevatedCellAlert).toBe(true);
    expect(evals[0].highImpact).toBe(true);
    expect(evals[0].flagLabel).toBe('ALERT >2% CELLS');
    expect(evals[0].beforeExample).toBe('1900-03-16');
    expect(evals[1].elevatedCellAlert).toBe(false);
    expect(evals[1].elevatedBlockAlert).toBe(false);
    expect(evals[1].highImpact).toBe(false);
    expect(evals[1].flagLabel).toBe('OK');
  });

  it('computes accurate run-to-run lineage diffs including >5% changed blocks and reasons', () => {
    const improved = computeRunDiff(
      {
        ...DATA_TRUST_RUN_A,
        blockForecastsKg: { A01: 4000, A02: 5000, A03: 4500 },
      },
      {
        ...DATA_TRUST_RUN_B,
        blockForecastsKg: { A01: 4100, A02: 5450, A03: 3900 },
        blockChangeReasons: {
          A02: 'STAGE_DATE_WRONG_ROW_FORMULA repair',
          A03: 'Outlier height masked to NaN',
        },
      }
    );
    expect(improved.status).toBe('IMPROVED');
    expect(improved.repairsDelta).toBe(-6);
    expect(improved.duplicateDelta).toBe(-2);
    expect(improved.p50TonnesDelta).toBe(6);
    expect(improved.hashChanged).toBe(true);
    expect(improved.changedBlocks.length).toBe(2);
    expect(improved.changedBlocks[0].blockId).toBe('A03');
    expect(improved.changedBlocks[0].reason).toContain('Outlier');

    const regressed = computeRunDiff(DATA_TRUST_RUN_B, DATA_TRUST_RUN_C);
    expect(regressed.status).toBe('REGRESSED');
  });

  it('creates immutable structured audit log entries with optional reason', () => {
    const entry = createAuditEntry({
      actor: 'Local Session',
      action: 'override_set',
      blockId: 'A52',
      summary: 'Updated survival & fruit set',
      beforeValue: '92%',
      afterValue: '96%',
      reason: 'Field supervisor recount after replanting',
    });
    expect(entry.id.startsWith('AUD-')).toBe(true);
    expect(entry.blockId).toBe('A52');
    expect(entry.reason).toBe('Field supervisor recount after replanting');
    expect(entry.timestamp.length).toBeGreaterThan(10);
  });
});
