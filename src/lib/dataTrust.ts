import { z } from 'zod';

export const ANOMALY_ALERT_THRESHOLD_PCT = 2.0;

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

export interface ZodBatchValidationResult {
  totalRows: number;
  validRows: ValidatedFieldImportRow[];
  rejectedRows: Array<{ rowNum: number; blockId: string; issues: string[] }>;
  duplicateBlockIds: string[];
  schemaPassPct: number;
}

export function validateImportBatchWithZod(
  rows: Array<Record<string, unknown>>
): ZodBatchValidationResult {
  const validRows: ValidatedFieldImportRow[] = [];
  const rejectedRows: ZodBatchValidationResult['rejectedRows'] = [];
  const seen = new Set<string>();
  const duplicateSet = new Set<string>();

  rows.forEach((raw, idx) => {
    const rowNum = idx + 2;
    const candidate = {
      blockId: String(raw.blockId ?? ''),
      date: raw.date ? String(raw.date) : undefined,
      zone: typeof raw.zone === 'number' ? raw.zone : undefined,
      dat: typeof raw.dat === 'number' ? raw.dat : undefined,
      canopyHeightCm: typeof raw.canopyHeightCm === 'number' ? raw.canopyHeightCm : undefined,
      stemDiameterMm: typeof raw.stemDiameterMm === 'number' ? raw.stemDiameterMm : undefined,
      survivalPct: typeof raw.survivalPct === 'number' ? raw.survivalPct : undefined,
      pestPct: typeof raw.pestPct === 'number' ? raw.pestPct : undefined,
      soilMoisturePct: typeof raw.soilMoisturePct === 'number' ? raw.soilMoisturePct : undefined,
      mktFruits: typeof raw.mktFruits === 'number' ? raw.mktFruits : undefined,
      actualHarvestKg: typeof raw.actualHarvestKg === 'number' ? raw.actualHarvestKg : undefined,
      gradeASharePct: typeof raw.gradeASharePct === 'number' ? raw.gradeASharePct : undefined,
    };

    const parsed = FieldImportRowSchema.safeParse(candidate);
    if (!parsed.success) {
      rejectedRows.push({
        rowNum,
        blockId: candidate.blockId || `ROW-${rowNum}`,
        issues: parsed.error.issues.map((i) => `${i.path.join('.') || 'row'}: ${i.message}`),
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
  flagLabel: 'OK' | 'ALERT >2% CELLS' | 'ALERT >2% BLOCKS';
}

export function evaluateRuleAnomalyRates(
  rules: Array<{
    code: string;
    plainTitle: string;
    severity: 'HIGH' | 'MEDIUM' | 'LOW';
    affectedCells: number;
    affectedBlocks: number;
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
  status: 'UNCHANGED' | 'IMPROVED' | 'REGRESSED' | 'CHANGED';
}

export function computeRunDiff(
  baseRun: { id: string } & LineageMetricsSnapshot,
  compareRun: { id: string } & LineageMetricsSnapshot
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

  let status: RunDiffResult['status'] = 'UNCHANGED';
  if (
    rowsDelta !== 0 ||
    repairsDelta !== 0 ||
    completenessDeltaPct !== 0 ||
    duplicateDelta !== 0 ||
    p50TonnesDelta !== 0 ||
    elevatedRulesDelta !== 0 ||
    hashChanged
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
