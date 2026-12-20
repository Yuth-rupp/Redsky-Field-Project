import {
  DEFAULT_CALIBRATION_PARAMS,
  type CalibrationParams,
  type FrozenForecastSnapshot,
  type Stage8WeighInRecord,
} from './calibration';

const DB_NAME = 'redsky86_stage8_v1';
const DB_VERSION = 1;
const STORE_WEIGHINS = 'weighins';
const STORE_SNAPSHOTS = 'frozen_snapshots';
const STORE_META = 'meta';

export type Stage8StorageMode = 'firestore' | 'indexeddb' | 'localstorage';

export interface HydratedStage8State {
  storageMode: Stage8StorageMode;
  weighIns: Record<string, Stage8WeighInRecord>;
  frozenSnapshots: FrozenForecastSnapshot[];
  activeSnapshotId: string | null;
  params: CalibrationParams;
}

const LS_FALLBACK_WEIGHINS = 'rs86_stage8_weighins';
const LS_FALLBACK_SNAPSHOTS = 'rs86_stage8_snapshots_v1';
const LS_FALLBACK_ACTIVE_SNAP = 'rs86_stage8_active_snapshot_v1';
const LS_FALLBACK_PARAMS = 'rs86_stage8_params_v1';

let dbPromise: Promise<IDBDatabase> | null = null;

function hasIndexedDB(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openStage8Db(): Promise<IDBDatabase> {
  if (!hasIndexedDB()) {
    return Promise.reject(new Error('IndexedDB unavailable'));
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_WEIGHINS)) {
        db.createObjectStore(STORE_WEIGHINS, { keyPath: 'blockId' });
      }
      if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
        db.createObjectStore(STORE_SNAPSHOTS, { keyPath: 'snapshotId' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error ?? new Error('Failed to open IndexedDB'));
    };
  });

  return dbPromise;
}

function idbGetAll<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result ?? []) as T[]);
    req.onerror = () => reject(req.error);
  });
}

function idbGetMeta<T>(db: IDBDatabase, key: string): Promise<T | null> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readonly');
    const req = tx.objectStore(STORE_META).get(key);
    req.onsuccess = () => resolve(req.result ? (req.result.value as T) : null);
    req.onerror = () => reject(req.error);
  });
}

function idbPut(db: IDBDatabase, storeName: string, value: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function idbDelete(db: IDBDatabase, storeName: string, key: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function idbClear(db: IDBDatabase, storeName: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function readLegacyWeighIns(): Record<string, Stage8WeighInRecord> {
  try {
    const raw = localStorage.getItem(LS_FALLBACK_WEIGHINS);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, Partial<Stage8WeighInRecord>>;
    const out: Record<string, Stage8WeighInRecord> = {};
    for (const [blockId, val] of Object.entries(parsed)) {
      if (val && typeof val.actualHarvestKg === 'number' && val.actualHarvestKg > 0) {
        out[blockId] = {
          blockId,
          actualHarvestKg: val.actualHarvestKg,
          harvestDate: val.harvestDate || new Date().toISOString().slice(0, 10),
          notes: val.notes,
          updatedAt: val.updatedAt || new Date().toISOString(),
          source: val.source || 'manual',
          synced: Boolean(val.synced),
        };
      }
    }
    return out;
  } catch {
    return {};
  }
}

export async function hydrateStage8State(): Promise<HydratedStage8State> {
  try {
    const db = await openStage8Db();
    const [rows, snaps, activeSnap, savedParams] = await Promise.all([
      idbGetAll<Stage8WeighInRecord>(db, STORE_WEIGHINS),
      idbGetAll<FrozenForecastSnapshot>(db, STORE_SNAPSHOTS),
      idbGetMeta<string | null>(db, 'activeSnapshotId'),
      idbGetMeta<CalibrationParams>(db, 'calibrationParams'),
    ]);

    const weighIns: Record<string, Stage8WeighInRecord> = {};
    for (const r of rows) {
      weighIns[r.blockId] = r;
    }

    // One-time migration from legacy localStorage weigh-ins when IDB is empty
    if (rows.length === 0) {
      const legacy = readLegacyWeighIns();
      const legacyEntries = Object.values(legacy);
      if (legacyEntries.length > 0) {
        await Promise.all(legacyEntries.map((rec) => idbPut(db, STORE_WEIGHINS, rec)));
        Object.assign(weighIns, legacy);
      }
    }

    const sortedSnaps = [...snaps].sort((a, b) => b.frozenAt.localeCompare(a.frozenAt));

    return {
      storageMode: 'indexeddb',
      weighIns,
      frozenSnapshots: sortedSnaps,
      activeSnapshotId: activeSnap ?? sortedSnaps[0]?.snapshotId ?? null,
      params: savedParams ? { ...DEFAULT_CALIBRATION_PARAMS, ...savedParams } : DEFAULT_CALIBRATION_PARAMS,
    };
  } catch {
    // Graceful localStorage fallback
    let frozenSnapshots: FrozenForecastSnapshot[] = [];
    let activeSnapshotId: string | null = null;
    let params = DEFAULT_CALIBRATION_PARAMS;
    try {
      const s = localStorage.getItem(LS_FALLBACK_SNAPSHOTS);
      if (s) frozenSnapshots = JSON.parse(s);
      activeSnapshotId = localStorage.getItem(LS_FALLBACK_ACTIVE_SNAP);
      const p = localStorage.getItem(LS_FALLBACK_PARAMS);
      if (p) params = { ...DEFAULT_CALIBRATION_PARAMS, ...JSON.parse(p) };
    } catch {
      // ignore
    }
    return {
      storageMode: 'localstorage',
      weighIns: readLegacyWeighIns(),
      frozenSnapshots,
      activeSnapshotId,
      params,
    };
  }
}

export async function dbPutWeighIn(record: Stage8WeighInRecord): Promise<void> {
  try {
    const db = await openStage8Db();
    await idbPut(db, STORE_WEIGHINS, record);
  } catch {
    // localStorage mirror handled by caller
  }
}

export async function dbPutWeighInsBatch(records: Stage8WeighInRecord[]): Promise<void> {
  try {
    const db = await openStage8Db();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_WEIGHINS, 'readwrite');
      const store = tx.objectStore(STORE_WEIGHINS);
      for (const r of records) store.put(r);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // localStorage mirror handled by caller
  }
}

export async function dbDeleteWeighIn(blockId: string): Promise<void> {
  try {
    const db = await openStage8Db();
    await idbDelete(db, STORE_WEIGHINS, blockId);
  } catch {
    // ignore
  }
}

export async function dbClearWeighIns(): Promise<void> {
  try {
    const db = await openStage8Db();
    await idbClear(db, STORE_WEIGHINS);
  } catch {
    // ignore
  }
}

export async function dbPutSnapshot(snapshot: FrozenForecastSnapshot): Promise<void> {
  try {
    const db = await openStage8Db();
    await idbPut(db, STORE_SNAPSHOTS, snapshot);
  } catch {
    try {
      const raw = localStorage.getItem(LS_FALLBACK_SNAPSHOTS);
      const list = raw ? (JSON.parse(raw) as FrozenForecastSnapshot[]) : [];
      const next = [snapshot, ...list.filter((s) => s.snapshotId !== snapshot.snapshotId)];
      localStorage.setItem(LS_FALLBACK_SNAPSHOTS, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
}

export async function dbDeleteSnapshot(snapshotId: string): Promise<void> {
  try {
    const db = await openStage8Db();
    await idbDelete(db, STORE_SNAPSHOTS, snapshotId);
  } catch {
    try {
      const raw = localStorage.getItem(LS_FALLBACK_SNAPSHOTS);
      const list = raw ? (JSON.parse(raw) as FrozenForecastSnapshot[]) : [];
      localStorage.setItem(
        LS_FALLBACK_SNAPSHOTS,
        JSON.stringify(list.filter((s) => s.snapshotId !== snapshotId))
      );
    } catch {
      // ignore
    }
  }
}

export async function dbSetActiveSnapshotId(snapshotId: string | null): Promise<void> {
  try {
    const db = await openStage8Db();
    await idbPut(db, STORE_META, { key: 'activeSnapshotId', value: snapshotId });
  } catch {
    try {
      if (snapshotId) localStorage.setItem(LS_FALLBACK_ACTIVE_SNAP, snapshotId);
      else localStorage.removeItem(LS_FALLBACK_ACTIVE_SNAP);
    } catch {
      // ignore
    }
  }
}

export async function dbSetCalibrationParams(params: CalibrationParams): Promise<void> {
  try {
    const db = await openStage8Db();
    await idbPut(db, STORE_META, { key: 'calibrationParams', value: params });
  } catch {
    try {
      localStorage.setItem(LS_FALLBACK_PARAMS, JSON.stringify(params));
    } catch {
      // ignore
    }
  }
}
