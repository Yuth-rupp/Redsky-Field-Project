import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
} from 'lucide-react';
import { useFarmState } from '../../hooks/useFarmState';
import { apiClient } from '../../services/apiClient';
import { downloadCsvFile } from '../../utils/calculations';
import { parseAndValidateFieldFile, type ParsedUploadResult } from '../../utils/xlsxExport';

export const FileImportTab: React.FC = () => {
  const {
    isLiveConnected,
    apiUrl,
    mergeUploadedOverrides,
    addToast,
    logSyncEvent,
  } = useFarmState();

  const [uploadResult, setUploadResult] = useState<ParsedUploadResult | null>(null);
  const [parsing, setParsing] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File) => {
    setParsing(true);
    try {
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
        'Scouting File Validated',
        `${parsed.validRows} of ${parsed.totalRows} rows passed schema validation (${parsed.anomalies.length} flags).`,
        'local'
      );
    } catch {
      addToast(
        'Unable to Parse File',
        'Upload a valid .csv or .xlsx scouting sheet containing block_id, zone, survival_pct, or harvest_kg columns.',
        'error'
      );
    } finally {
      setParsing(false);
    }
  };

  const handleDownloadValidSample = () => {
    downloadCsvFile(
      'RedSky86_Valid_Scouting_Sample.csv',
      ['block_id', 'zone', 'survival_pct', 'mkt_fruits', 'actual_harvest_kg'],
      [
        ['A01', 1, 92.5, 23.0, 20450],
        ['A03', 1, 88.0, 19.5, 17800],
        ['B34', 8, 93.0, 15.5, 14100],
        ['A54', 9, 96.5, 29.0, 26100],
      ]
    );
  };

  const handleDownloadAnomalySample = () => {
    downloadCsvFile(
      'RedSky86_Anomaly_Test_Sample.csv',
      ['block_id', 'zone', 'survival_pct', 'mkt_fruits', 'actual_harvest_kg'],
      [
        ['A01', 1, 91.5, 22.0, 19850],
        ['A03', 1, 68.0, 18.5, 14900],
        ['B34', 8, 92.0, 74.0, 13400],
        ['BAD99', 12, 118, 99, 0],
      ]
    );
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Field Scouting Data Import &amp; Schema Validation
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Upload field scouting CSV or Excel workbooks to validate block IDs, survival ranges, and fruit counts before committing to live farm state.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadValidSample}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Download className="h-3.5 w-3.5 text-emerald-500" />
            Valid Sample CSV
          </button>
          <button
            type="button"
            onClick={handleDownloadAnomalySample}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Download className="h-3.5 w-3.5 text-amber-500" />
            Anomaly Test CSV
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
        className={`mt-5 flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
          dragActive
            ? 'border-rose-500 bg-rose-50/50 dark:bg-rose-950/20'
            : 'border-slate-200 bg-slate-50/60 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900/40'
        }`}
      >
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-rose-600 shadow-xs dark:bg-slate-800 dark:text-rose-400">
          <FileSpreadsheet className="h-5 w-5" />
        </div>
        <div className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
          {parsing ? 'Validating workbook schema...' : 'Drop a field scouting .csv or .xlsx workbook here'}
        </div>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Expected columns: <span className="font-mono">block_id</span>,{' '}
          <span className="font-mono">zone</span>,{' '}
          <span className="font-mono">survival_pct</span>,{' '}
          <span className="font-mono">mkt_fruits</span>,{' '}
          <span className="font-mono">actual_harvest_kg</span>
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
          className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-rose-600 dark:hover:bg-rose-700"
        >
          <Upload className="h-3.5 w-3.5" />
          Select Workbook File
        </button>
      </div>

      {/* Live Validation Preview */}
      {uploadResult && (
        <div className="mt-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-4 dark:bg-slate-900/60">
            <div>
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                {uploadResult.fileName}{' '}
                <span className="font-normal text-slate-500">
                  (Sheet: {uploadResult.sheetName})
                </span>
              </div>
              <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {uploadResult.validRows} valid rows · {uploadResult.anomalies.length} validation flags ·{' '}
                {uploadResult.schemaMatchPct}% schema match
              </div>
            </div>
            <button
              type="button"
              disabled={uploadResult.validRows === 0}
              onClick={() => {
                const cleanRows = uploadResult.previewRows.filter((r) => r.valid);
                mergeUploadedOverrides(cleanRows);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Commit Clean Rows to Farm State ({uploadResult.validRows})
            </button>
          </div>

          {uploadResult.anomalies.length > 0 && (
            <div className="rounded-xl bg-amber-50/70 p-3.5 dark:bg-amber-950/20">
              <div className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                Flagged Validation Anomalies ({uploadResult.anomalies.length})
              </div>
              <ul className="mt-2 space-y-1 text-xs text-amber-800 dark:text-amber-300">
                {uploadResult.anomalies.slice(0, 6).map((a, i) => (
                  <li key={i}>
                    <span className="font-mono font-semibold">{a.blockId}</span> ({a.field}): {a.issue}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-400">
                <tr>
                  <th className="px-3.5 py-2.5">Block ID</th>
                  <th className="px-3.5 py-2.5">Zone</th>
                  <th className="px-3.5 py-2.5 text-right">Survival %</th>
                  <th className="px-3.5 py-2.5 text-right">Mkt Fruits</th>
                  <th className="px-3.5 py-2.5 text-right">Harvest kg</th>
                  <th className="px-3.5 py-2.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {uploadResult.previewRows.slice(0, 12).map((row, idx) => (
                  <tr key={`${row.blockId}-${idx}`}>
                    <td className="px-3.5 py-2.5 font-mono font-semibold text-slate-900 dark:text-white">
                      {row.blockId}
                    </td>
                    <td className="px-3.5 py-2.5 text-slate-600 dark:text-slate-300">
                      Zone {row.zone}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono tabular-nums">
                      {row.survivalPct}%
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono tabular-nums">
                      {row.mktFruits}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono tabular-nums">
                      {row.actualHarvestKg ? row.actualHarvestKg.toLocaleString() : '—'}
                    </td>
                    <td className="px-3.5 py-2.5 text-right">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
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
  );
};
