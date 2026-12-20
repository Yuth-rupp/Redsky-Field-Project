import type {
  CashLedgerEntry,
  DatabaseTableStat,
  DensityMode,
  PaymentTerms,
  PresetKey,
  YieldScenario,
} from '../data/farmTypes';

export const DEFAULT_API_URL =
  (typeof import.meta !== 'undefined' &&
    (import.meta.env?.VITE_API_BASE_URL || import.meta.env?.VITE_API_URL)) ||
  'http://localhost:8000/api/v1';

const STORAGE_KEY = 'rs86_api_url';

export function isStaticHostingEnvironment(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  return (
    host.endsWith('.vercel.app') ||
    host.endsWith('.netlify.app') ||
    host.endsWith('.github.io') ||
    host.endsWith('.pages.dev')
  );
}

export function hasCustomSavedApiUrl(): boolean {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return Boolean(saved && saved.trim() && !saved.includes('localhost') && !saved.includes('127.0.0.1'));
  } catch {
    return false;
  }
}

export interface ApiResult<T = unknown> {
  ok: boolean;
  source: 'postgresql' | 'offline';
  data?: T;
  error?: string;
  latencyMs?: number;
}

export interface BlockFilterParams {
  zone?: number;
  category?: 'A' | 'B';
  status?: 'planted' | 'idle';
}

export interface BlockPatchPayload {
  status?: 'planted' | 'idle';
  simulate_planting?: boolean;
  planting_date?: string;
  notes?: string;
}

export interface HarvestLogPayload {
  actual_harvest_kg: number;
  pick_date?: string;
  notes?: string;
}

export interface PredictPayload {
  category: 'A' | 'B';
  area_ha: number;
  survival_pct: number;
  young_fruits_per_plant: number;
  true_to_type_pct: number;
  fruit_length_mm: number;
  fruit_diameter_mm: number;
  density: DensityMode;
}

export interface PredictResponse {
  mkt_fruits_per_plant?: number;
  single_fruit_vol_cm3?: number;
  yri_pct?: number;
  predicted_harvest_tonnes?: number;
  estimated_net_profit_usd?: number;
  model_name?: string;
}

export interface CashflowQueryParams {
  preset: PresetKey;
  payment_terms: PaymentTerms;
  density: DensityMode;
  yield_scenario: YieldScenario;
  soil_adjusted: boolean;
  opening_cash_usd: number;
  simulate_idle: boolean;
}

export interface CashLedgerPayload {
  date: string;
  type: 'INFLOW' | 'OUTFLOW';
  category: string;
  description: string;
  amount_usd: number;
}

export interface DashboardSummaryResponse {
  status?: string;
  database?: string;
  tables?: Partial<Record<DatabaseTableStat['tableName'], number>>;
  kpis?: Record<string, number | string>;
  zones?: unknown[];
  soil_savings_usd?: number;
}

export interface SseFarmEvent {
  type: string;
  message?: string;
  timestamp?: string;
  payload?: Record<string, unknown>;
}

export function getSavedApiUrl(): string {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved && saved.trim() ? saved.trim() : DEFAULT_API_URL;
  } catch {
    return DEFAULT_API_URL;
  }
}

export function saveApiUrl(url: string): string {
  const cleaned = url.trim().replace(/\/+$/, '') || DEFAULT_API_URL;
  try {
    localStorage.setItem(STORAGE_KEY, cleaned);
  } catch {
    // ignore storage quota
  }
  return cleaned;
}

async function requestJson<T>(
  baseUrl: string,
  path: string,
  options: RequestInit = {},
  timeoutMs = 15000
): Promise<ApiResult<T>> {
  const url = `${baseUrl.replace(/\/+$/, '')}${path}`;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  const start = performance.now();

  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(options.body && !(options.body instanceof FormData)
          ? { 'Content-Type': 'application/json' }
          : {}),
        ...(options.headers || {}),
      },
    });
    window.clearTimeout(timer);
    const latencyMs = Math.round(performance.now() - start);

    if (!res.ok) {
      return {
        ok: false,
        source: 'offline',
        error: `HTTP ${res.status} ${res.statusText}`,
        latencyMs,
      };
    }

    const data = (await res.json()) as T;
    return { ok: true, source: 'postgresql', data, latencyMs };
  } catch (err) {
    window.clearTimeout(timer);
    const latencyMs = Math.round(performance.now() - start);
    const message = err instanceof Error ? err.message : 'Backend unreachable';
    return { ok: false, source: 'offline', error: message, latencyMs };
  }
}

export const apiClient = {
  /** GET /dashboard/summary — Aggregated KPIs, zone rollups, soil-lab savings & table counts */
  async getDashboardSummary(baseUrl = getSavedApiUrl()): Promise<ApiResult<DashboardSummaryResponse>> {
    return requestJson<DashboardSummaryResponse>(baseUrl, '/dashboard/summary', { method: 'GET' });
  },

  /** GET /blocks?zone=&category=&status= — Filterable 113-block list */
  async getBlocks(
    filters: BlockFilterParams = {},
    baseUrl = getSavedApiUrl()
  ): Promise<ApiResult<{ blocks: unknown[]; total: number }>> {
    const qs = new URLSearchParams();
    if (filters.zone !== undefined) qs.set('zone', String(filters.zone));
    if (filters.category) qs.set('category', filters.category);
    if (filters.status) qs.set('status', filters.status);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return requestJson(baseUrl, `/blocks${suffix}`, { method: 'GET' });
  },

  /** PATCH /blocks/{block_id} — Activate an idle block or update status in farm_blocks */
  async patchBlock(
    blockId: string,
    payload: BlockPatchPayload,
    baseUrl = getSavedApiUrl()
  ): Promise<ApiResult<{ block_id: string; status: string }>> {
    return requestJson(baseUrl, `/blocks/${encodeURIComponent(blockId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  /** POST /blocks/{block_id}/harvest — Record actual harvest picks into harvest_logs */
  async postBlockHarvest(
    blockId: string,
    payload: HarvestLogPayload,
    baseUrl = getSavedApiUrl()
  ): Promise<ApiResult<{ block_id: string; actual_harvest_kg: number }>> {
    return requestJson(baseUrl, `/blocks/${encodeURIComponent(blockId)}/harvest`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  /** POST /predict — Run live ExtraTrees / RandomForest inference for What-If simulator */
  async postPredict(
    payload: PredictPayload,
    baseUrl = getSavedApiUrl()
  ): Promise<ApiResult<PredictResponse>> {
    return requestJson<PredictResponse>(baseUrl, '/predict', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  /** GET /cashflow — Compute 10-month treasury curve & 5x5 matrix from live DB totals */
  async getCashflow(
    query: CashflowQueryParams,
    baseUrl = getSavedApiUrl()
  ): Promise<ApiResult<Record<string, unknown>>> {
    const qs = new URLSearchParams({
      preset: query.preset,
      payment_terms: query.payment_terms,
      density: query.density,
      yield_scenario: query.yield_scenario,
      soil_adjusted: String(query.soil_adjusted),
      opening_cash_usd: String(query.opening_cash_usd),
      simulate_idle: String(query.simulate_idle),
    });
    return requestJson(baseUrl, `/cashflow?${qs.toString()}`, { method: 'GET' });
  },

  /** POST /cashflow/ledger — Persist income/expense entries into cash_ledger */
  async postCashflowLedger(
    entry: CashLedgerPayload,
    baseUrl = getSavedApiUrl()
  ): Promise<ApiResult<CashLedgerEntry>> {
    return requestJson<CashLedgerEntry>(baseUrl, '/cashflow/ledger', {
      method: 'POST',
      body: JSON.stringify(entry),
    });
  },

  /** POST /etl/upload-excel — Upload raw .xlsx, run 15-rule ETL cleaner, upsert to PostgreSQL & log etl_audit_runs */
  async uploadRawExcel(
    file: File,
    baseUrl = getSavedApiUrl()
  ): Promise<ApiResult<{ run_id?: string; anomalies_repaired?: number; rows_upserted?: number; message?: string }>> {
    const formData = new FormData();
    formData.append('file', file);
    return requestJson(
      baseUrl,
      '/etl/upload-excel',
      {
        method: 'POST',
        body: formData,
      },
      20000
    );
  },

  /** GET /exports/workbook — Download 6-tab Master Excel workbook generated from PostgreSQL */
  async downloadMasterWorkbook(
    baseUrl = getSavedApiUrl()
  ): Promise<ApiResult<{ filename: string }>> {
    const url = `${baseUrl.replace(/\/+$/, '')}/exports/workbook`;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 15000);

    try {
      const res = await fetch(url, { method: 'GET', signal: controller.signal });
      window.clearTimeout(timer);
      if (!res.ok) {
        return { ok: false, source: 'offline', error: `HTTP ${res.status}` };
      }
      const blob = await res.blob();
      const filename = 'RedSky86_Master_Cashflow_Workbook.xlsx';
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(objectUrl);
      return { ok: true, source: 'postgresql', data: { filename } };
    } catch (err) {
      window.clearTimeout(timer);
      return {
        ok: false,
        source: 'offline',
        error: err instanceof Error ? err.message : 'Backend unreachable',
      };
    }
  },

  /** GET /events — Server-Sent Events (SSE) listener for live DB & ETL updates */
  subscribeToEvents(
    baseUrl: string,
    onEvent: (evt: SseFarmEvent) => void,
    onStatusChange: (connected: boolean) => void
  ): () => void {
    if (typeof EventSource === 'undefined') {
      onStatusChange(false);
      return () => {};
    }

    const url = `${baseUrl.replace(/\/+$/, '')}/events`;
    let es: EventSource | null = null;
    try {
      es = new EventSource(url);
      es.onopen = () => {
        onStatusChange(true);
      };
      es.onmessage = (e) => {
        try {
          const parsed = JSON.parse(e.data) as SseFarmEvent;
          onEvent(parsed);
        } catch {
          onEvent({ type: 'message', message: String(e.data) });
        }
      };
      es.onerror = () => {
        onStatusChange(false);
        es?.close();
      };
    } catch {
      onStatusChange(false);
    }

    return () => {
      es?.close();
    };
  },
};

/**
 * Generates an Excel-compatible 6-tab SpreadsheetML (.xls) workbook directly in the browser
 * when PostgreSQL / FastAPI is offline so the 6-Tab Master Workbook download button always works.
 */
export function downloadOfflineSixTabWorkbook(sheets: { name: string; headers: string[]; rows: (string | number)[][] }[]) {
  const escXml = (v: string | number) =>
    String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const worksheetXml = sheets
    .map((sheet) => {
      const headerRow = `<Row>${sheet.headers
        .map((h) => `<Cell><Data ss:Type="String">${escXml(h)}</Data></Cell>`)
        .join('')}</Row>`;
      const dataRows = sheet.rows
        .map(
          (r) =>
            `<Row>${r
              .map((cell) => {
                const isNum = typeof cell === 'number' && Number.isFinite(cell);
                return `<Cell><Data ss:Type="${isNum ? 'Number' : 'String'}">${escXml(cell)}</Data></Cell>`;
              })
              .join('')}</Row>`
        )
        .join('');
      return `<Worksheet ss:Name="${escXml(sheet.name.slice(0, 31))}"><Table>${headerRow}${dataRows}</Table></Worksheet>`;
    })
    .join('');

  const xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
${worksheetXml}
</Workbook>`;

  const blob = new Blob([xml], { type: 'application/vnd.ms-excel;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', 'RedSky86_Master_6Tab_Workbook_Offline.xls');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
