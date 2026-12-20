import { z } from 'zod';

export const ANOMALY_ALERT_THRESHOLD_PCT = 2.0;
export const BLOCK_RUN_DIFF_THRESHOLD_PCT = 5.0;

export const FieldImportRowSchema = z.object({
  blockId: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[AB]\d{2}\*?$/, 'Block ID must match A01–B57 pattern'),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD')
    .optional(),
  zone: z.number().int().min(1).max(10).optional(),
  dat: z.number().int().min(0).max(180).optional(),
  canopyHeightCm: z.number().min(5).max(160).optional(),
  stemDiameterMm: z.number().min(1).max(35).optional(),
  survivalPct: z.number().min(0).max(100).optional(),
  pestPct: z.number().min(0).max(100).optional(),
  soilMoisturePct: z.number().min(0).max(100).optional(),
  mktFruits: z.number().min(0).max(65).optional(),
  actualHarvestKg: z.number().positive().max(25000).optional(),
  gradeASharePct: z.number().min(0).max(100).optional(),
});

export type ValidatedFieldImportRow = z.infer<typeof FieldImportRowSchema>;

export interface RejectedImportRow {
  rowNum: number;
  blockId: string;
  issues: string[];
  fixHints: string[];
}

export interface ZodBatchValidationResult {
  totalRows: number;
  validRows: ValidatedFieldImportRow[];
  rejectedRows: RejectedImportRow[];
  duplicateBlockIds: string[];
  schemaPassPct: number;
}

const FIELD_FIX_HINTS: Record<string, string> = {
  blockId: 'Use canonical A01–B57 format (e.g. A52 or B11*)',
  date: 'Format date as YYYY-MM-DD (e.g. 2026-10-18)',
  zone: 'Enter an integer zone between 1 and 10',
  dat: 'Enter integer days after transplanting (0–180)',
  canopyHeightCm: 'Enter canopy height in cm between 5 and 160',
  stemDiameterMm: 'Enter stem diameter in mm between 1 and 35',
  survivalPct: 'Enter a numeric percentage between 0 and 100',
  pestPct: 'Enter a numeric percentage between 0 and 100',
  soilMoisturePct: 'Enter a numeric percentage between 0 and 100',
  mktFruits: 'Enter marketable fruits/plant between 0 and 65',
  actualHarvestKg: 'Enter a positive scale weight in kg (<=25,000)',
  gradeASharePct: 'Enter Grade A share percentage between 0 and 100',
};

function getFixHint(field: string): string {
  return (
    FIELD_FIX_HINTS[field] ??
    'Verify column header matches template and cell contains a valid value'
  );
}

export function validateImportBatchWithZod(
  rows: Array<Record<string, unknown>>
): ZodBatchValidationResult {
  const validRows: ValidatedFieldImportRow[] = [];
  const rejectedRows: RejectedImportRow[] = [];
  const seen = new Set<string>();
  const duplicateSet = new Set<string>();

  rows.forEach((raw, idx) => {
    const rowNum = idx + 2;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      rejectedRows.push({
        rowNum,
        blockId: `ROW-${rowNum}`,
        issues: ['row: Malformed row object (expected key-value columns)'],
        fixHints: ['Re-export the CSV with header row on line 1 and comma-separated values'],
      });
      return;
    }

    const candidate = {
      blockId: typeof raw.blockId === 'string' ? raw.blockId : String(raw.blockId ?? ''),
      date: raw.date !== undefined && raw.date !== null && raw.date !== '' ? String(raw.date) : undefined,
      zone: typeof raw.zone === 'number' && Number.isFinite(raw.zone) ? raw.zone : undefined,
      dat: typeof raw.dat === 'number' && Number.isFinite(raw.dat) ? raw.dat : undefined,
      canopyHeightCm:
        typeof raw.canopyHeightCm === 'number' && Number.isFinite(raw.canopyHeightCm)
          ? raw.canopyHeightCm
          : undefined,
      stemDiameterMm:
        typeof raw.stemDiameterMm === 'number' && Number.isFinite(raw.stemDiameterMm)
          ? raw.stemDiameterMm
          : undefined,
      survivalPct:
        typeof raw.survivalPct === 'number' && Number.isFinite(raw.survivalPct)
          ? raw.survivalPct
          : undefined,
      pestPct:
        typeof raw.pestPct === 'number' && Number.isFinite(raw.pestPct) ? raw.pestPct : undefined,
      soilMoisturePct:
        typeof raw.soilMoisturePct === 'number' && Number.isFinite(raw.soilMoisturePct)
          ? raw.soilMoisturePct
          : undefined,
      mktFruits:
        typeof raw.mktFruits === 'number' && Number.isFinite(raw.mktFruits)
          ? raw.mktFruits
          : undefined,
      actualHarvestKg:
        typeof raw.actualHarvestKg === 'number' && Number.isFinite(raw.actualHarvestKg)
          ? raw.actualHarvestKg
          : undefined,
      gradeASharePct:
        typeof raw.gradeASharePct === 'number' && Number.isFinite(raw.gradeASharePct)
          ? raw.gradeASharePct
          : undefined,
    };

    const parsed = FieldImportRowSchema.safeParse(candidate);
    if (!parsed.success) {
      const issues: string[] = [];
      const fixHintSet = new Set<string>();
      for (const issue of parsed.error.issues) {
        const fieldKey = String(issue.path[0] ?? 'row');
        issues.push(`${issue.path.join('.') || 'row'}: ${issue.message}`);
        fixHintSet.add(`${fieldKey}: ${getFixHint(fieldKey)}`);
      }
      rejectedRows.push({
        rowNum,
        blockId: candidate.blockId.trim() || `ROW-${rowNum}`,
        issues,
        fixHints: Array.from(fixHintSet),
      });
      return;
    }

    if (seen.has(parsed.data.blockId)) {
      duplicateSet.add(parsed.data.blockId);
    } else {
      seen.add(parsed.data.blockId);
    }
    validRows.push(parsed.data);
  });

  const totalRows = rows.length;
  const schemaPassPct =
    totalRows === 0 ? 100 : Number(((validRows.length / totalRows) * 100).toFixed(1));

  return {
    totalRows,
    validRows,
    rejectedRows,
    duplicateBlockIds: Array.from(duplicateSet),
    schemaPassPct,
  };
}

export interface RuleRateEvaluation {
  code: string;
  title: string;
  severity: 'HIGH' | 'MEDIUM' | 'LOW';
  affectedCells: number;
  affectedBlocks: number;
  cellRatePct: number;
  blockRatePct: number;
  elevatedCellAlert: boolean;
  elevatedBlockAlert: boolean;
  highImpact: boolean;
  beforeExample?: string;
  afterExample?: string;
  flagLabel: 'OK' | 'ALERT >2% CELLS' | 'ALERT >2% BLOCKS';
}

export function evaluateRuleAnomalyRates(
  rules: Array<{
    code: string;
    plainTitle: string;
    severity: 'HIGH' | 'MEDIUM' | 'LOW';
    affectedCells: number;
    affectedBlocks: number;
    beforeExample?: string;
    afterExample?: string;
  }>,
  totalCells: number,
  totalBlocks: number,
  thresholdPct = ANOMALY_ALERT_THRESHOLD_PCT
): RuleRateEvaluation[] {
  const safeCells = Math.max(1, totalCells);
  const safeBlocks = Math.max(1, totalBlocks);

  return rules.map((r) => {
    const cellRatePct = Number(((r.affectedCells / safeCells) * 100).toFixed(2));
    const blockRatePct = Number(((r.affectedBlocks / safeBlocks) * 100).toFixed(1));
    const elevatedCellAlert = cellRatePct > thresholdPct;
    const elevatedBlockAlert = blockRatePct > thresholdPct;
    const highImpact = elevatedCellAlert || elevatedBlockAlert;
    const flagLabel: RuleRateEvaluation['flagLabel'] = elevatedCellAlert
      ? 'ALERT >2% CELLS'
      : elevatedBlockAlert
      ? 'ALERT >2% BLOCKS'
      : 'OK';

    return {
      code: r.code,
      title: r.plainTitle,
      severity: r.severity,
      affectedCells: r.affectedCells,
      affectedBlocks: r.affectedBlocks,
      cellRatePct,
      blockRatePct,
      elevatedCellAlert,
      elevatedBlockAlert,
      highImpact,
      beforeExample: r.beforeExample,
      afterExample: r.afterExample,
      flagLabel,
    };
  });
}

export interface LineageMetricsSnapshot {
  rowsProcessed: number;
  repairsApplied: number;
  completenessPct: number;
  duplicateCount: number;
  p50Tonnes: number;
  elevatedRulesCount: number;
  dataHash: string;
  blockForecastsKg?: Record<string, number>;
  blockChangeReasons?: Record<string, string>;
}

export interface ChangedBlockDiff {
  blockId: string;
  beforeKg: number;
  afterKg: number;
  deltaPct: number;
  reason: string;
}

export interface RunDiffResult {
  baseRunId: string;
  compareRunId: string;
  rowsDelta: number;
  repairsDelta: number;
  completenessDeltaPct: number;
  duplicateDelta: number;
  p50TonnesDelta: number;
  elevatedRulesDelta: number;
  hashChanged: boolean;
  changedBlocks: ChangedBlockDiff[];
  status: 'UNCHANGED' | 'IMPROVED' | 'REGRESSED' | 'CHANGED';
}

export function computeRunDiff(
  baseRun: { id: string } & LineageMetricsSnapshot,
  compareRun: { id: string } & LineageMetricsSnapshot,
  blockDeltaThresholdPct = BLOCK_RUN_DIFF_THRESHOLD_PCT
): RunDiffResult {
  const rowsDelta = compareRun.rowsProcessed - baseRun.rowsProcessed;
  const repairsDelta = compareRun.repairsApplied - baseRun.repairsApplied;
  const completenessDeltaPct = Number(
    (compareRun.completenessPct - baseRun.completenessPct).toFixed(2)
  );
  const duplicateDelta = compareRun.duplicateCount - baseRun.duplicateCount;
  const p50TonnesDelta = Number((compareRun.p50Tonnes - baseRun.p50Tonnes).toFixed(1));
  const elevatedRulesDelta = compareRun.elevatedRulesCount - baseRun.elevatedRulesCount;
  const hashChanged = compareRun.dataHash !== baseRun.dataHash;

  const changedBlocks: ChangedBlockDiff[] = [];
  if (baseRun.blockForecastsKg && compareRun.blockForecastsKg) {
    const ids = new Set([
      ...Object.keys(baseRun.blockForecastsKg),
      ...Object.keys(compareRun.blockForecastsKg),
    ]);
    for (const blockId of ids) {
      const beforeKg = baseRun.blockForecastsKg[blockId];
      const afterKg = compareRun.blockForecastsKg[blockId];
      if (typeof beforeKg !== 'number' || typeof afterKg !== 'number' || beforeKg <= 0) continue;
      const deltaPct = Number((((afterKg - beforeKg) / beforeKg) * 100).toFixed(1));
      if (Math.abs(deltaPct) > blockDeltaThresholdPct) {
        const reason =
          compareRun.blockChangeReasons?.[blockId] ??
          baseRun.blockChangeReasons?.[blockId] ??
          'Updated QA/QC inputs or stage-date repair';
        changedBlocks.push({
          blockId,
          beforeKg: Math.round(beforeKg),
          afterKg: Math.round(afterKg),
          deltaPct,
          reason,
        });
      }
    }
    changedBlocks.sort((a, b) => Math.abs(b.deltaPct) - Math.abs(a.deltaPct));
  }

  let status: RunDiffResult['status'] = 'UNCHANGED';
  if (
    rowsDelta !== 0 ||
    repairsDelta !== 0 ||
    completenessDeltaPct !== 0 ||
    duplicateDelta !== 0 ||
    p50TonnesDelta !== 0 ||
    elevatedRulesDelta !== 0 ||
    hashChanged ||
    changedBlocks.length > 0
  ) {
    if (
      completenessDeltaPct >= 0 &&
      duplicateDelta <= 0 &&
      elevatedRulesDelta <= 0 &&
      repairsDelta <= 0
    ) {
      status = 'IMPROVED';
    } else if (completenessDeltaPct < 0 || duplicateDelta > 0 || elevatedRulesDelta > 0) {
      status = 'REGRESSED';
    } else {
      status = 'CHANGED';
    }
  }

  return {
    baseRunId: baseRun.id,
    compareRunId: compareRun.id,
    rowsDelta,
    repairsDelta,
    completenessDeltaPct,
    duplicateDelta,
    p50TonnesDelta,
    elevatedRulesDelta,
    hashChanged,
    changedBlocks,
    status,
  };
}

export type OverrideAuditAction =
  | 'override_set'
  | 'override_cleared'
  | 'stage8_weighin'
  | 'stage8_cleared'
  | 'csv_batch'
  | 'baseline_reset';

export interface OverrideAuditEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: OverrideAuditAction;
  blockId: string;
  summary: string;
  beforeValue?: string;
  afterValue?: string;
  reason?: string;
}

export function createAuditEntry(
  params: Omit<OverrideAuditEntry, 'id' | 'timestamp'>
): OverrideAuditEntry {
  return {
    ...params,
    id: `AUD-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    timestamp: new Date().toISOString(),
  };
}
