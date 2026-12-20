// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_CALIBRATION_PARAMS } from './calibration';
import {
  dbClearWeighIns,
  dbDeleteSnapshot,
  dbDeleteWeighIn,
  dbPutSnapshot,
  dbPutWeighIn,
  dbPutWeighInsBatch,
  dbSetActiveSnapshotId,
  dbSetCalibrationParams,
  hydrateStage8State,
} from './stage8Db';

describe('stage8Db localStorage fallback mode', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('hydrates legacy localStorage weigh-ins and persists snapshots/params when IndexedDB is unavailable', async () => {
    localStorage.setItem(
      'rs86_stage8_weighins',
      JSON.stringify({
        A01: { actualHarvestKg: 8200, harvestDate: '2026-12-01' },
        BAD: { actualHarvestKg: -10 },
      })
    );

    const state = await hydrateStage8State();
    expect(state.storageMode).toBe('localstorage');
    expect(state.weighIns.A01.actualHarvestKg).toBe(8200);
    expect(state.weighIns.BAD).toBeUndefined();

    const snap = {
      snapshotId: 'snap-1',
      label: 'Pre-harvest lock',
      frozenAt: '2026-12-01T00:00:00Z',
      dataHash: 'abc123',
      integrityHash: 'deadbeef',
      blockCount: 98,
      totalP10Tonnes: 303,
      totalP50Tonnes: 917.2,
      totalP90Tonnes: 2143.1,
      forecasts: [],
    };
    await dbPutSnapshot(snap);
    await dbSetActiveSnapshotId('snap-1');
    await dbSetCalibrationParams({ ...DEFAULT_CALIBRATION_PARAMS, zoneKappa: 7 });

    const reloaded = await hydrateStage8State();
    expect(reloaded.frozenSnapshots.length).toBe(1);
    expect(reloaded.activeSnapshotId).toBe('snap-1');
    expect(reloaded.params.zoneKappa).toBe(7);

    await dbSetActiveSnapshotId(null);
    await dbDeleteSnapshot('snap-1');
    await dbPutWeighIn(state.weighIns.A01);
    await dbPutWeighInsBatch([state.weighIns.A01]);
    await dbDeleteWeighIn('A01');
    await dbClearWeighIns();

    const cleared = await hydrateStage8State();
    expect(cleared.frozenSnapshots.length).toBe(0);
    expect(cleared.activeSnapshotId).toBeNull();
  });
});
