import { describe, expect, it } from 'vitest';
import { DEFAULT_CALIBRATION_PARAMS } from '../lib/calibration';
import { createIndexedDbStorageAdapter } from './storage';

describe('Stage 8 storage adapter', () => {
  it('supports export/import round-trip JSON and rejects malformed payloads', () => {
    const adapter = createIndexedDbStorageAdapter();
    const json = adapter.exportJson({
      weighIns: {
        A01: {
          blockId: 'A01',
          actualHarvestKg: 4250,
          harvestDate: '2026-10-18',
          updatedAt: '2026-10-18T08:00:00Z',
          source: 'manual',
          synced: false,
        },
      },
      frozenSnapshots: [],
      activeSnapshotId: null,
      params: DEFAULT_CALIBRATION_PARAMS,
    });

    const parsed = adapter.importJson(json);
    expect(parsed.schemaVersion).toBe('1.0.0');
    expect(parsed.weighIns.A01.actualHarvestKg).toBe(4250);
    expect(() => adapter.importJson('{"bad":true}')).toThrow(/weighIns/);
  });

  it('queues offline mutations and flushes cleanly', async () => {
    const adapter = createIndexedDbStorageAdapter();
    const before = adapter.getPendingSyncCount();
    adapter.enqueueSync({ op: 'upsert_weighin', blockId: 'A02', payload: { kg: 3900 } });
    expect(adapter.getPendingSyncCount()).toBe(before + 1);
    const res = await adapter.flushSyncQueue();
    expect(res.flushed).toBeGreaterThanOrEqual(1);
    expect(res.remaining).toBe(0);
    expect(adapter.getPendingSyncCount()).toBe(0);
  });
});
