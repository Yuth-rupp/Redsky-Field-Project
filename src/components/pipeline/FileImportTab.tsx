import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardPlus,
  Download,
  FileSpreadsheet,
  History,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { BulkCsvBatchRow } from '../../data/farmTypes';
import { useFarmState } from '../../hooks/useFarmState';
import { validateImportBatchWithZod } from '../../lib/dataTrust';
import { apiClient } from '../../services/apiClient';
import { downloadCsvFile, formatSignedUsd, formatUsd } from '../../utils/calculations';
import type { ParsedUploadResult } from '../../utils/xlsxExport';

export const FileImportTab: React.FC = () => {
  const {
    isLiveConnected,
    apiUrl,
    dailyUpdateLog,
    hasSessionModifications,
    previewBulkCsvBatch,
    applyBulkCsvBatch,
    resetToVerifiedBaseline,
    openDailyDataInput,
    addToast,
    logSyncEvent,
  } = useFarmState();

  const [uploadResult, setUploadResult] = useState<ParsedUploadResult | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parsing, setParsing] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [justAppliedFile, setJustAppliedFile] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const todayIso = new Date().toISOString().slice(0, 10);

  const handleFile = async (file: File) => {
    setParsing(true);
    setParseError(null);
    setJustAppliedFile(null);
    try {
      const { parseAndValidateFieldFile } = await import('../../utils/xlsxExport');
      const parsed = await parseAndValidateFieldFile(file);
      setUploadResult(parsed);
      logSyncEvent(
        'local',
        parsed.anomalies.length > 0 ? 'warn' : 'ok',
        `Validated ${file.name}: ${parsed.validRows}/${parsed.totalRows} valid rows (${parsed.schemaMatchPct}% schema match).`
      );

      if (isLiveConnected && file.name.toLowerCase().endsWith('.xlsx')) {
        const res = await apiClient.uploadRawExcel(file, apiUrl);
        if (res.ok) {
          addToast(
            'Workbook Synced to Database',
            res.data?.message || `Uploaded ${file.name} to live API pipeline.`,
            'postgresql'
          );
          return;
        }
      }

      addToast(
        'Daily Field File Validated',
        `${parsed.validRows} of ${parsed.totalRows} rows ready for live re-analysis (${parsed.anomalies.length} flags).`,
        'local'
      );
    } catch (err) {
      const detail = err instanceof Error ? err.message : 'Invalid file structure';
      setParseError(
        `Could not parse "${file.name}": ${detail}. Ensure UTF-8 .csv or .xlsx with a header row including block_id.`
      );
      addToast(
        'Unable to Parse File',
        'Upload a valid .csv or .xlsx sheet containing block_id plus scouting or harvest columns.',
        'error'
      );
    } finally {
      setParsing(false);
    }
  };

  const handleDownloadTodayTemplate = () => {
    downloadCsvFile(
      `RedSky86_Daily_Field_Template_${todayIso}.csv`,
      [
        'date',
        'block_id',
        'dat',
        'canopy_height_cm',
        'stem_diameter_mm',
        'survival_pct',
        'pest_pct',
        'actual_harvest_kg',
      ],
      [
        [todayIso, 'A52', 45, 36.5, 11.4, 96.0, 22, ''],
        [todayIso, 'A54', 78, 62.0, 14.2, 95.5, 18, 5240],
        [todayIso, 'B34', 72, 54.0, 12.6, 91.0, 34, ''],
        [todayIso, 'A01', 64, 48.5, 11.8, 86.5, 29, 3980],
        [todayIso, 'A49', 14, 18.5, 8.2, 93.0, 16, ''],
      ]
    );
    addToast(
      'Template Downloaded',
      `Exported RedSky86_Daily_Field_Template_${todayIso}.csv with 8 daily columns.`,
      'info'
    );
  };

  const handleSimulateTodayBatch = async () => {
    setJustAppliedFile(null);
    const simulatedRows: Record<string, unknown>[] = [
      {
        date: todayIso,
        block_id: 'A52',
        dat: 46,
        canopy_height_cm: 39.0,
        stem_diameter_mm: 11.8,
        survival_pct: 96.5,
        pest_pct: 20,
        actual_harvest_kg: '',
      },
      {
        date: todayIso,
        block_id: 'A54',
        dat: 80,
        canopy_height_cm: 64.5,
        stem_diameter_mm: 14.5,
        survival_pct: 96.0,
        pest_pct: 16,
        actual_harvest_kg: 5420,
      },
      {
        date: todayIso,
        block_id: 'B34',
        dat: 74,
        canopy_height_cm: 55.0,
        stem_diameter_mm: 12.8,
        survival_pct: 92.5,
        pest_pct: 28,
        actual_harvest_kg: 4680,
      },
      {
        date: todayIso,
        block_id: 'A01',
        dat: 66,
        canopy_height_cm: 51.0,
        stem_diameter_mm: 12.1,
        survival_pct: 88.0,
        pest_pct: 24,
        actual_harvest_kg: '',
      },
      {
        date: todayIso,
        block_id: 'A49',
        dat: 18,
        canopy_height_cm: 22.0,
        stem_diameter_mm: 8.8,
        survival_pct: 94.0,
        pest_pct: 15,
        actual_harvest_kg: '',
      },
    ];
    const { validateFieldDataRows } = await import('../../utils/xlsxExport');
    const parsed = validateFieldDataRows(
      simulatedRows,
      `Simulated_Daily_Field_Batch_${todayIso}.csv`,
      'DailyScouting'
    );
    setUploadResult(parsed);
    addToast(
      'Simulated 5-Block Batch Ready',
      'Review the Live Impact Diff Card below and click Apply Batch & Re-Analyze.',
      'info'
    );
  };

  const validBatchRows = useMemo<BulkCsvBatchRow[]>(() => {
    if (!uploadResult) return [];
    return uploadResult.previewRows
      .filter((r) => r.valid)
      .map((r) => ({
        date: r.date,
        blockId: r.blockId,
        dat: r.dat,
        canopyHeightCm: r.canopyHeightCm,
        stemDiameterMm: r.stemDiameterMm,
        survivalPct: r.survivalPct,
        pestPct: r.pestPct,
        soilMoisturePct: r.soilMoisturePct,
        mktFruits: r.mktFruits,
        actualHarvestKg: r.actualHarvestKg,
        gradeASharePct: r.gradeASharePct,
      }));
  }, [uploadResult]);

  const batchImpact = useMemo(
    () => (validBatchRows.length > 0 ? previewBulkCsvBatch(validBatchRows) : null),
    [previewBulkCsvBatch, validBatchRows]
  );

  const zodReport = useMemo(
    () =>
      uploadResult
        ? validateImportBatchWithZod(
            uploadResult.previewRows as unknown as Array<Record<string, unknown>>
          )
        : null,
    [uploadResult]
  );

  const handleApplyBatch = () => {
    if (!uploadResult || validBatchRows.length === 0) return;
    applyBulkCsvBatch(validBatchRows, uploadResult.fileName);
    setJustAppliedFile(uploadResult.fileName);
    setUploadResult(null);
  };

  const formatTimestamp = (iso: string) => {
    try {
      return new Date(iso).toLocaleString('en-GB', {
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso.slice(0, 16);
    }
  };

  return (
    <div className="space-y-6">
      {/* Card 1: Bulk CSV Uploader & Live Impact Preview */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Bulk Daily Field Data Ingestion &amp; Live Re-Analysis
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Upload daily scouting or packhouse weigh-in CSV/Excel batches to validate ranges, preview exact farm-wide deltas, and update every view immediately.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadTodayTemplate}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-[#3085D2]/40 hover:bg-[#EFF6FF] hover:text-[#256DB0] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Download className="h-3.5 w-3.5 text-[#3085D2]" />
              Download Today&apos;s CSV Template
            </button>
            <button
              type="button"
              onClick={handleSimulateTodayBatch}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#bce032] bg-[#D0F24B] px-3 py-1.5 text-xs font-semibold text-[#17242B] shadow-xs transition-colors hover:bg-[#c3e63d]"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#17242B]" />
              Simulate Today&apos;s Field Batch (5 Blocks)
            </button>
          </div>
        </div>

        {/* Drag & Drop Upload Zone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            const file = e.dataTransfer.files?.[0];
            if (file) handleFile(file);
          }}
          className={`mt-5 flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors ${
            dragActive
              ? 'border-[#3085D2] bg-[#EFF6FF]/70 dark:bg-sky-950/30'
              : 'border-slate-200 bg-slate-50/60 hover:border-[#3085D2]/50 dark:border-slate-700 dark:bg-slate-900/40'
          }`}
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-[#3085D2] shadow-xs dark:bg-slate-800 dark:text-sky-400">
            <FileSpreadsheet className="h-5 w-5" />
          </div>
          <div className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
            {parsing
              ? 'Validating daily CSV schema & ranges...'
              : 'Drop today’s field scouting .csv or .xlsx batch here'}
          </div>
          <p className="mt-1 max-w-2xl text-xs text-slate-500 dark:text-slate-400">
            Supported columns:{' '}
            <span className="font-mono text-[11px]">
              date, block_id, dat, canopy_height_cm, stem_diameter_mm, survival_pct, pest_pct, actual_harvest_kg
            </span>
          </p>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx,.xls"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleFile(file);
              e.target.value = '';
            }}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#3085D2] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#256DB0]"
          >
            <Upload className="h-3.5 w-3.5" />
            Select Daily CSV / Excel File
          </button>
        </div>

        {parseError && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/30 dark:text-rose-200"
          >
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <span>{parseError}</span>
          </div>
        )}

        {justAppliedFile && !uploadResult && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/30 dark:text-emerald-200">
            <div className="flex items-center gap-2 font-medium">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <span>
                Applied <strong className="font-mono">{justAppliedFile}</strong> — Command Center KPIs, Spatial Map, Stage 8 calibration, and 12-month cashflow are now live-updated.
              </span>
            </div>
          </div>
        )}

        {/* Live Validation & Impact Diff Preview */}
        {uploadResult && (
          <div className="mt-6 space-y-4">
            {/* Zod Schema Gate Banner */}
            {zodReport && (
              <div
                className={`rounded-xl border px-4 py-3 text-xs ${
                  zodReport.rejectedRows.length > 0 || zodReport.duplicateBlockIds.length > 0
                    ? 'border-amber-200 bg-amber-50/75 text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/25 dark:text-amber-200'
                    : 'border-emerald-200 bg-emerald-50/75 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-950/25 dark:text-emerald-200'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold">
                    {zodReport.rejectedRows.length > 0 || zodReport.duplicateBlockIds.length > 0 ? (
                      <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    ) : (
                      <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    )}
                    <span>
                      Zod Schema Gate · {zodReport.schemaPassPct}% Pass ({zodReport.validRows.length}/
                      {zodReport.totalRows} strict rows)
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 font-mono text-[11px]">
                    <span>{zodReport.rejectedRows.length} rejected</span>
                    <span>{zodReport.duplicateBlockIds.length} duplicate IDs</span>
                  </div>
                </div>
                {zodReport.duplicateBlockIds.length > 0 && (
                  <div className="mt-1.5 text-[11px]">
                    Duplicate block IDs detected:{' '}
                    <span className="font-mono font-semibold">
                      {zodReport.duplicateBlockIds.join(', ')}
                    </span>
                  </div>
                )}
                {zodReport.rejectedRows.length > 0 && (
                  <ul className="mt-2 space-y-1.5 border-t border-amber-200/70 pt-2 text-[11px] dark:border-amber-500/20">
                    {zodReport.rejectedRows.slice(0, 5).map((rej) => (
                      <li key={`${rej.rowNum}-${rej.blockId}`}>
                        <div className="font-mono font-semibold">
                          Row {rej.rowNum} ({rej.blockId}): {rej.issues.join(' · ')}
                        </div>
                        {rej.fixHints.length > 0 && (
                          <div className="mt-0.5 text-[10px] text-amber-800/90 dark:text-amber-300/90">
                            Fix hint: {rej.fixHints.join(' · ')}
                          </div>
                        )}
                      </li>
                    ))}
                    {zodReport.rejectedRows.length > 5 && (
                      <li className="italic opacity-80">
                        +{zodReport.rejectedRows.length - 5} more rejected rows
                      </li>
                    )}
                  </ul>
                )}
              </div>
            )}

            {/* Live Impact Diff Card */}
            {batchImpact && (
              <div className="rounded-xl border border-[#3085D2]/30 bg-[#EFF6FF]/65 p-4 dark:border-sky-500/30 dark:bg-sky-950/25">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-[#1E3A5F] dark:text-sky-200">
                      Live Impact Diff · {uploadResult.fileName}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                      {uploadResult.validRows} of {uploadResult.totalRows} valid rows ·{' '}
                      {uploadResult.anomalies.length} validation flags · {uploadResult.schemaMatchPct}% schema match
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setUploadResult(null)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                    >
                      Discard
                    </button>
                    <button
                      type="button"
                      disabled={validBatchRows.length === 0}
                      onClick={handleApplyBatch}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#3085D2] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#256DB0] disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Apply Batch &amp; Re-Analyze
                    </button>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 border-t border-[#3085D2]/15 pt-3 sm:grid-cols-3 sm:divide-x sm:divide-[#3085D2]/15 dark:border-sky-500/20 dark:sm:divide-sky-500/20">
                  <div className="sm:pr-3">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Blocks Updating
                    </div>
                    <div className="mt-1 font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                      {batchImpact.blocksAffected} blocks
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                      {batchImpact.newlyPlantedBlocks > 0
                        ? `${batchImpact.newlyPlantedBlocks} newly planted`
                        : 'All active blocks'}
                      {batchImpact.weighInBlocks > 0
                        ? ` · ${batchImpact.weighInBlocks} Stage 8 weigh-ins`
                        : ''}
                    </div>
                  </div>

                  <div className="sm:px-3">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Projected Farm Yield Delta (P50)
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                      <span>{batchImpact.farmBeforeP50Tonnes} t</span>
                      <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                      <span>{batchImpact.farmAfterP50Tonnes} t</span>
                    </div>
                    <div
                      className={`mt-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                        batchImpact.farmYieldDeltaTonnes >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {batchImpact.farmYieldDeltaTonnes >= 0 ? '+' : ''}
                      {batchImpact.farmYieldDeltaTonnes.toFixed(2)} t estate shift
                    </div>
                  </div>

                  <div className="sm:pl-3">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Projected Net Cashflow Delta
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                      <span>{formatUsd(batchImpact.farmBeforeNetUsd, true)}</span>
                      <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                      <span>{formatUsd(batchImpact.farmAfterNetUsd, true)}</span>
                    </div>
                    <div
                      className={`mt-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                        batchImpact.farmNetDeltaUsd >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {formatSignedUsd(batchImpact.farmNetDeltaUsd)} risk-adjusted net
                    </div>
                  </div>
                </div>
              </div>
            )}

            {uploadResult.anomalies.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 dark:border-amber-500/30 dark:bg-amber-950/20">
                <div className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                  Flagged Validation Anomalies ({uploadResult.anomalies.length})
                </div>
                <ul className="mt-2 space-y-1 text-xs text-amber-800 dark:text-amber-300">
                  {uploadResult.anomalies.slice(0, 6).map((a, i) => (
                    <li key={i}>
                      <span className="font-mono font-semibold">{a.blockId}</span> ({a.field}):{' '}
                      {a.issue}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-400">
                  <tr>
                    <th className="px-3.5 py-2.5">Date</th>
                    <th className="px-3.5 py-2.5">Block ID</th>
                    <th className="px-3.5 py-2.5 text-right">DAT</th>
                    <th className="px-3.5 py-2.5 text-right">Height / Stem</th>
                    <th className="px-3.5 py-2.5 text-right">Survival %</th>
                    <th className="px-3.5 py-2.5 text-right">Pest %</th>
                    <th className="px-3.5 py-2.5 text-right">Harvest kg</th>
                    <th className="px-3.5 py-2.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {uploadResult.previewRows.slice(0, 15).map((row, idx) => (
                    <tr key={`${row.blockId}-${idx}`}>
                      <td className="px-3.5 py-2.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                        {row.date ?? todayIso}
                      </td>
                      <td className="px-3.5 py-2.5 font-mono font-semibold text-slate-900 dark:text-white">
                        {row.blockId}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {row.dat !== undefined ? `${row.dat}d` : '—'}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {row.canopyHeightCm !== undefined ? `${row.canopyHeightCm}cm` : '—'} /{' '}
                        {row.stemDiameterMm !== undefined ? `${row.stemDiameterMm}mm` : '—'}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                        {row.survivalPct !== undefined ? `${row.survivalPct}%` : '—'}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {row.pestPct !== undefined ? `${row.pestPct}%` : '—'}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                        {row.actualHarvestKg ? row.actualHarvestKg.toLocaleString() : '—'}
                      </td>
                      <td className="px-3.5 py-2.5 text-right">
                        <span
                          className={`inline-flex rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                            row.valid
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                              : 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                          }`}
                        >
                          {row.valid ? 'Verified' : 'Quarantined'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Card 2: Recent Data Updates & Audit Trail */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <History className="h-4 w-4 text-[#3085D2]" />
              Recent Data Updates &amp; Audit Trail ({dailyUpdateLog.length})
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Every manual scouting log, weigh-in, and CSV batch persists locally and tracks exact farm yield and net cashflow deltas.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openDailyDataInput()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-[#3085D2]/40 hover:bg-[#EFF6FF] hover:text-[#256DB0] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <ClipboardPlus className="h-3.5 w-3.5 text-[#3085D2]" />
              Log Single Block
            </button>
            <button
              type="button"
              disabled={!hasSessionModifications && dailyUpdateLog.length === 0}
              onClick={resetToVerifiedBaseline}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-45 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-rose-500/40 dark:hover:bg-rose-950/30 dark:hover:text-rose-300"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset to Verified DNTY Baseline
            </button>
          </div>
        </div>

        {dailyUpdateLog.length === 0 ? (
          <div className="mt-5 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-6 py-10 text-center dark:border-slate-800 dark:bg-slate-900/30">
            <div className="text-sm font-semibold text-slate-900 dark:text-white">
              Verified DNTY Baseline Active — No Daily Updates Logged Yet
            </div>
            <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
              Log a single-block scouting reading, record a packhouse weigh-in, or simulate today&apos;s 5-block CSV batch to see live re-analysis deltas recorded here.
            </p>
            <button
              type="button"
              onClick={() => openDailyDataInput()}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#3085D2] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#256DB0]"
            >
              <ClipboardPlus className="h-3.5 w-3.5" />
              Log First Entry
            </button>
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-400">
                <tr>
                  <th className="px-3.5 py-2.5">Timestamp / Date</th>
                  <th className="px-3.5 py-2.5">Source</th>
                  <th className="px-3.5 py-2.5 text-right">Blocks</th>
                  <th className="px-3.5 py-2.5">Summary</th>
                  <th className="px-3.5 py-2.5 text-right">Yield Delta</th>
                  <th className="px-3.5 py-2.5 text-right">Net Delta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {dailyUpdateLog.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      <div className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                        {rec.date}
                      </div>
                      <div className="font-mono text-[10px] tabular-nums text-slate-400">
                        {formatTimestamp(rec.timestamp)}
                      </div>
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      <span
                        className={`inline-flex rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                          rec.source === 'csv_batch'
                            ? 'bg-[#EFF6FF] text-[#256DB0] dark:bg-sky-500/15 dark:text-sky-300'
                            : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                        }`}
                      >
                        {rec.source === 'csv_batch' ? 'CSV Batch' : 'Manual'}
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
                      {rec.blocksAffected}
                    </td>
                    <td className="px-3.5 py-2.5 text-slate-600 dark:text-slate-300">
                      {rec.summary}
                    </td>
                    <td
                      className={`px-3.5 py-2.5 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                        rec.yieldDeltaTons > 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : rec.yieldDeltaTons < 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {rec.yieldDeltaTons >= 0 ? '+' : ''}
                      {rec.yieldDeltaTons.toFixed(2)} t
                    </td>
                    <td
                      className={`px-3.5 py-2.5 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                        rec.netDeltaUsd > 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : rec.netDeltaUsd < 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {formatSignedUsd(rec.netDeltaUsd)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
