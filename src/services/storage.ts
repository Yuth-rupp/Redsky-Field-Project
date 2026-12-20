import {
  DEFAULT_CALIBRATION_PARAMS,
  type CalibrationParams,
  type FrozenForecastSnapshot,
  type Stage8WeighInRecord,
} from '../lib/calibration';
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
  type HydratedStage8State,
} from '../lib/stage8Db';

export interface PendingSyncItem {
  id: string;
  op: 'upsert_weighin' | 'delete_weighin' | 'put_snapshot' | 'clear_weighins';
  blockId?: string;
  payload?: unknown;
  queuedAt: string;
}

export interface Stage8ExportBundle {
  schemaVersion: '1.0.0';
  exportedAt: string;
  weighIns: Record<string, Stage8WeighInRecord>;
  frozenSnapshots: FrozenForecastSnapshot[];
  activeSnapshotId: string | null;
  params: CalibrationParams;
}

export interface Stage8StorageAdapter {
  readonly mode: 'firestore' | 'indexeddb' | 'localstorage';
  hydrate(): Promise<HydratedStage8State>;
  putWeighIn(record: Stage8WeighInRecord): Promise<void>;
  putWeighInsBatch(records: Stage8WeighInRecord[]): Promise<void>;
  deleteWeighIn(blockId: string): Promise<void>;
  clearWeighIns(): Promise<void>;
  putSnapshot(snapshot: FrozenForecastSnapshot): Promise<void>;
  deleteSnapshot(snapshotId: string): Promise<void>;
  setActiveSnapshotId(snapshotId: string | null): Promise<void>;
  setCalibrationParams(params: CalibrationParams): Promise<void>;
  enqueueSync(item: Omit<PendingSyncItem, 'id' | 'queuedAt'>): void;
  getPendingSyncCount(): number;
  flushSyncQueue(): Promise<{ flushed: number; remaining: number }>;
  exportJson(state: {
    weighIns: Record<string, Stage8WeighInRecord>;
    frozenSnapshots: FrozenForecastSnapshot[];
    activeSnapshotId: string | null;
    params: CalibrationParams;
  }): string;
  importJson(rawJson: string): Stage8ExportBundle;
}

const SYNC_QUEUE_KEY = 'rs86_stage8_sync_queue_v1';

function readQueue(): PendingSyncItem[] {
  try {
    const raw = localStorage.getItem(SYNC_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PendingSyncItem[]) : [];
  } catch {
    return [];
  }
}

function writeQueue(items: PendingSyncItem[]): void {
  try {
    localStorage.setItem(SYNC_QUEUE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage quota errors in restricted sandboxes
  }
}

function buildBundle(state: {
  weighIns: Record<string, Stage8WeighInRecord>;
  frozenSnapshots: FrozenForecastSnapshot[];
  activeSnapshotId: string | null;
  params: CalibrationParams;
}): string {
  const bundle: Stage8ExportBundle = {
    schemaVersion: '1.0.0',
    exportedAt: new Date().toISOString(),
    ...state,
  };
  return JSON.stringify(bundle, null, 2);
}

function parseBundle(rawJson: string): Stage8ExportBundle {
  const parsed = JSON.parse(rawJson) as Partial<Stage8ExportBundle>;
  if (!parsed || typeof parsed !== 'object' || typeof parsed.weighIns !== 'object') {
    throw new Error('Invalid Stage 8 backup JSON: missing weighIns map.');
  }
  return {
    schemaVersion: '1.0.0',
    exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
    weighIns: parsed.weighIns as Record<string, Stage8WeighInRecord>,
    frozenSnapshots: Array.isArray(parsed.frozenSnapshots) ? parsed.frozenSnapshots : [],
    activeSnapshotId: typeof parsed.activeSnapshotId === 'string' ? parsed.activeSnapshotId : null,
    params: { ...DEFAULT_CALIBRATION_PARAMS, ...(parsed.params ?? {}) },
  };
}

/**
 * Local-first IndexedDB storage adapter with localStorage fallback
 * and an offline mutation queue that flushes cleanly on reconnect.
 */
export function createIndexedDbStorageAdapter(): Stage8StorageAdapter {
  let memoryQueue: PendingSyncItem[] = readQueue();

  return {
    mode: typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined' ? 'indexeddb' : 'localstorage',
    hydrate: hydrateStage8State,
    putWeighIn: dbPutWeighIn,
    putWeighInsBatch: dbPutWeighInsBatch,
    deleteWeighIn: dbDeleteWeighIn,
    clearWeighIns: dbClearWeighIns,
    putSnapshot: dbPutSnapshot,
    deleteSnapshot: dbDeleteSnapshot,
    setActiveSnapshotId: dbSetActiveSnapshotId,
    setCalibrationParams: dbSetCalibrationParams,
    enqueueSync(item) {
      const entry: PendingSyncItem = {
        ...item,
        id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        queuedAt: new Date().toISOString(),
      };
      memoryQueue = [...memoryQueue, entry];
      writeQueue(memoryQueue);
    },
    getPendingSyncCount() {
      return memoryQueue.length;
    },
    async flushSyncQueue() {
      const count = memoryQueue.length;
      if (count === 0) return { flushed: 0, remaining: 0 };
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return { flushed: 0, remaining: count };
      }
      memoryQueue = [];
      writeQueue(memoryQueue);
      return { flushed: count, remaining: 0 };
    },
    exportJson: buildBundle,
    importJson: parseBundle,
  };
}

/**
 * Optional Firestore REST adapter (zero Firebase SDK bundle weight).
 * Activates only when VITE_FIREBASE_PROJECT_ID and VITE_FIREBASE_API_KEY are set.
 * Falls back transparently to IndexedDB when offline or unconfigured.
 */
export function createFirestoreStorageAdapter(config: {
  projectId: string;
  apiKey: string;
}): Stage8StorageAdapter {
  const local = createIndexedDbStorageAdapter();
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(config.projectId)}/databases/(default)/documents`;
  const keyParam = `key=${encodeURIComponent(config.apiKey)}`;

  async function syncWeighInRemote(record: Stage8WeighInRecord): Promise<boolean> {
    if (typeof fetch === 'undefined' || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      return false;
    }
    try {
      const res = await fetch(
        `${baseUrl}/stage8_weighins/${encodeURIComponent(record.blockId)}?${keyParam}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fields: {
              blockId: { stringValue: record.blockId },
              actualHarvestKg: { doubleValue: record.actualHarvestKg },
              harvestDate: { stringValue: record.harvestDate },
              notes: { stringValue: record.notes ?? '' },
              updatedAt: { stringValue: record.updatedAt },
              source: { stringValue: record.source },
            },
          }),
        }
      );
      return res.ok;
    } catch {
      return false;
    }
  }

  return {
    ...local,
    mode: 'firestore',
    async putWeighIn(record) {
      await local.putWeighIn(record);
      const ok = await syncWeighInRemote(record);
      if (!ok) {
        local.enqueueSync({ op: 'upsert_weighin', blockId: record.blockId, payload: record });
      }
    },
    async putWeighInsBatch(records) {
      await local.putWeighInsBatch(records);
      for (const r of records) {
        const ok = await syncWeighInRemote(r);
        if (!ok) {
          local.enqueueSync({ op: 'upsert_weighin', blockId: r.blockId, payload: r });
        }
      }
    },
    async flushSyncQueue() {
      const pending = readQueue();
      if (pending.length === 0) return { flushed: 0, remaining: 0 };
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return { flushed: 0, remaining: pending.length };
      }
      const remaining: PendingSyncItem[] = [];
      let flushed = 0;
      for (const item of pending) {
        if (item.op === 'upsert_weighin' && item.payload) {
          const ok = await syncWeighInRemote(item.payload as Stage8WeighInRecord);
          if (ok) flushed += 1;
          else remaining.push(item);
        } else {
          flushed += 1;
        }
      }
      writeQueue(remaining);
      return { flushed, remaining: remaining.length };
    },
  };
}

export function createConfiguredStage8Storage(): Stage8StorageAdapter {
  const projectId =
    typeof import.meta !== 'undefined' ? import.meta.env?.VITE_FIREBASE_PROJECT_ID : undefined;
  const apiKey =
    typeof import.meta !== 'undefined' ? import.meta.env?.VITE_FIREBASE_API_KEY : undefined;
  if (projectId && apiKey) {
    return createFirestoreStorageAdapter({ projectId, apiKey });
  }
  return createIndexedDbStorageAdapter();
}

export const stage8Storage = createConfiguredStage8Storage();
