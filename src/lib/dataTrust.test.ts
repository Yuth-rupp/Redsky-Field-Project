import { describe, expect, it } from 'vitest';
import {
  computeRunDiff,
  createAuditEntry,
  evaluateRuleAnomalyRates,
  validateImportBatchWithZod,
} from './dataTrust';

describe('Data Trust & Lineage engine', () => {
  it('validates field import rows with Zod and detects duplicates and bad ranges', () => {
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
        survivalPct: 145, // invalid > 100
      },
    ]);

    expect(res.totalRows).toBe(3);
    expect(res.validRows.length).toBe(2);
    expect(res.rejectedRows.length).toBe(1);
    expect(res.duplicateBlockIds).toEqual(['A01']);
    expect(res.schemaPassPct).toBeCloseTo(66.7, 1);
  });

  it('flags QA/QC rules exceeding 2% of total cells or blocks', () => {
    const evals = evaluateRuleAnomalyRates(
      [
        { code: 'R1', plainTitle: 'Date shift', severity: 'HIGH', affectedCells: 1200, affectedBlocks: 40 },
        { code: 'R2', plainTitle: 'Rare typo', severity: 'LOW', affectedCells: 2, affectedBlocks: 1 },
      ],
      40590,
      113
    );

    expect(evals[0].elevatedCellAlert).toBe(true);
    expect(evals[0].flagLabel).toBe('ALERT >2% CELLS');
    expect(evals[1].elevatedCellAlert).toBe(false);
    expect(evals[1].elevatedBlockAlert).toBe(false);
    expect(evals[1].flagLabel).toBe('OK');
  });

  it('computes accurate run-to-run lineage diffs and status classification', () => {
    const improved = computeRunDiff(
      {
        id: 'RUN-A',
        rowsProcessed: 129,
        repairsApplied: 1590,
        completenessPct: 99.1,
        duplicateCount: 2,
        p50Tonnes: 460,
        elevatedRulesCount: 4,
        dataHash: 'aaa',
      },
      {
        id: 'RUN-B',
        rowsProcessed: 129,
        repairsApplied: 1584,
        completenessPct: 100,
        duplicateCount: 0,
        p50Tonnes: 466,
        elevatedRulesCount: 3,
        dataHash: 'bbb',
      }
    );
    expect(improved.status).toBe('IMPROVED');
    expect(improved.repairsDelta).toBe(-6);
    expect(improved.duplicateDelta).toBe(-2);
    expect(improved.p50TonnesDelta).toBe(6);
    expect(improved.hashChanged).toBe(true);

    const regressed = computeRunDiff(
      {
        id: 'RUN-B',
        rowsProcessed: 129,
        repairsApplied: 1584,
        completenessPct: 100,
        duplicateCount: 0,
        p50Tonnes: 466,
        elevatedRulesCount: 3,
        dataHash: 'bbb',
      },
      {
        id: 'RUN-C',
        rowsProcessed: 129,
        repairsApplied: 1620,
        completenessPct: 98.4,
        duplicateCount: 1,
        p50Tonnes: 455,
        elevatedRulesCount: 5,
        dataHash: 'ccc',
      }
    );
    expect(regressed.status).toBe('REGRESSED');
  });

  it('creates immutable structured audit log entries', () => {
    const entry = createAuditEntry({
      actor: 'Local Session',
      action: 'override_set',
      blockId: 'A52',
      summary: 'Updated survival & fruit set',
      beforeValue: '92%',
      afterValue: '96%',
    });
    expect(entry.id.startsWith('AUD-')).toBe(true);
    expect(entry.blockId).toBe('A52');
    expect(entry.timestamp.length).toBeGreaterThan(10);
  });
});
