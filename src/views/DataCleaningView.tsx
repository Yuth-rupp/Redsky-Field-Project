import React, { useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  FileSpreadsheet,
  Filter,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { HelpPopover } from '../components/HelpPopover';
import {
  CELL_REPAIR_EXAMPLES,
  ETL_ANOMALY_RULES,
  ETL_AUDIT_SUMMARY,
  STAGE_FUNNEL_STEPS,
} from '../data/farmData';
import type { EtlAnomalyRule, ViewMode } from '../data/farmTypes';

interface DataCleaningViewProps {
  viewMode: ViewMode;
  darkMode: boolean;
  isLiveConnected: boolean;
  onUploadExcel: (file: File) => Promise<{
    source: 'postgresql' | 'local';
    message: string;
  }>;
}

type CategoryFilter = 'all' | EtlAnomalyRule['category'];

const CATEGORY_LABELS: Record<CategoryFilter, string> = {
  all: 'All 15 Rules (1,597)',
  formula_bug: 'Formula Bugs (1,394)',
  protocol_mismatch: '20-vs-50 Header (143)',
  consistency: 'Count ≠ 20 (26)',
  completeness: 'Idle / Flags (16)',
  plausibility: 'Outliers & .5 (10)',
  structural: 'Orphans & Gaps (8)',
};

export const DataCleaningView: React.FC<DataCleaningViewProps> = ({
  viewMode,
  darkMode,
  isLiveConnected,
  onUploadExcel,
}) => {
  const [catFilter, setCatFilter] = useState<CategoryFilter>('all');
  const [selectedRuleCode, setSelectedRuleCode] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadReport, setUploadReport] = useState<{
    filename: string;
    sizeKb: number;
    mode: 'local' | 'postgresql';
    message: string;
    checkedAt: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const filteredRules = ETL_ANOMALY_RULES.filter((r) => {
    if (selectedRuleCode) return r.code === selectedRuleCode;
    return catFilter === 'all' || r.category === catFilter;
  });

  const filteredExamples = CELL_REPAIR_EXAMPLES.filter((ex) => {
    if (selectedRuleCode) return ex.ruleCode === selectedRuleCode;
    return catFilter === 'all' || ex.category === catFilter;
  });

  const topAnomalyChart = [
    { name: 'Pest Year-1900 Bugs', count: 1238, code: 'PEST_DATE_FORMULA_BUG', color: '#C84B31' },
    { name: 'Off-by-One Stage Dates', count: 152, code: 'STAGE_DATE_WRONG_ROW_FORMULA', color: '#D97706' },
    { name: '20-vs-50 Fruit Header', count: 143, code: 'FRUIT_SAMPLE_SUM_20_VS_HEADER_50', color: '#0D9488' },
    { name: 'Missing Plant Dates', count: 15, code: 'MISSING_PLANTING_DATE', color: '#0284C7' },
    { name: 'New Growth ≠ 20', count: 14, code: 'COUNT_SUM_NOT_20_NEW_GROWTH', color: '#64748B' },
    { name: 'Other 10 Rules (#REF!, Orphans)', count: 35, code: 'STAGE_DATE_FORMULA_ERROR', color: '#0F3D2E' },
  ];

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    const sizeKb = Math.max(1, Math.round(file.size / 1024));
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (ext !== 'xlsx' && ext !== 'csv' && ext !== 'xls') {
      setUploadReport({
        filename: file.name,
        sizeKb,
        mode: 'local',
        message: 'Unsupported file type. Please drop a Red Sky 86 .xlsx or .csv field sheet.',
        checkedAt: new Date().toLocaleTimeString(),
      });
      return;
    }

    setUploading(true);
    const result = await onUploadExcel(file);
    setUploadReport({
      filename: file.name,
      sizeKb,
      mode: result.source,
      message: result.message,
      checkedAt: new Date().toLocaleTimeString(),
    });
    setUploading(false);
  };

  const gridStroke = darkMode ? '#1e293b' : '#e2e8f0';
  const tickColor = darkMode ? '#94a3b8' : '#64748b';

  return (
    <div className="space-y-6">
      {/* Plain-English Hero Summary */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-3xl">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#0D9488] dark:text-teal-400">
              <ShieldCheck className="h-4 w-4" />
              <span>Automated Field Sheet QA/QC Audit</span>
            </div>
            <h2 className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
              Why Raw Field Spreadsheets Needed Automated Cleaning
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Before forecasting yield or cashflow, our pipeline audited{' '}
              <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                {ETL_AUDIT_SUMMARY.rawCellsScanned.toLocaleString()}
              </span>{' '}
              cells in <span className="font-mono text-xs">{ETL_AUDIT_SUMMARY.sourceWorkbook}</span> and automatically repaired{' '}
              <span className="font-mono font-bold text-[#C84B31] tabular-nums">
                {ETL_AUDIT_SUMMARY.totalAnomaliesRepaired.toLocaleString()}
              </span>{' '}
              spreadsheet errors across{' '}
              <span className="font-semibold text-slate-900 dark:text-white">
                {ETL_AUDIT_SUMMARY.deterministicRulesCount} deterministic rules
              </span>
              —preventing year-1900 dates, shifted harvest schedules, and wrong sample denominators from distorting farm decisions.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 shrink-0">
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-800/50">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Raw Cells</div>
              <div className="mt-0.5 font-mono text-lg font-bold text-slate-900 tabular-nums dark:text-white">
                40,590
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">96.07% raw</div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-800/50">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Fixed</div>
              <div className="mt-0.5 font-mono text-lg font-bold text-[#C84B31] tabular-nums">
                1,597
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">15 rules</div>
            </div>
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 dark:border-emerald-900 dark:bg-emerald-950/40">
              <div className="text-[11px] text-emerald-800 dark:text-emerald-300">Clean Health</div>
              <div className="mt-0.5 font-mono text-lg font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                100.0%
              </div>
              <div className="text-[11px] text-emerald-700 dark:text-emerald-300">4 orphans cut</div>
            </div>
          </div>
        </div>
      </div>

      {/* Funnel + Anomaly Breakdown Side-by-Side */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* 0-150 DAT Crop Stage Completeness Funnel */}
        <div className="xl:col-span-6 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                0–150 DAT Crop Stage Completeness Funnel
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                How many of the 113 mapped blocks have reached each field measurement milestone
              </p>
            </div>
            <HelpPopover
              viewMode={viewMode}
              guide={{
                title: 'Crop Stage Completeness Funnel',
                what: 'Tracks how blocks progress from initial farm layout (113) through transplanting (98) up to 75-DAT first harvest sizing (45).',
                why: 'Because blocks were planted in staggered cohorts, younger blocks have not reached 60 or 75 DAT yet—which determines which ML accuracy tier applies.',
                action: 'Prioritize logging 60-DAT fruit counts for the 14 blocks currently sitting at 45 DAT to upgrade their forecast accuracy to R² ≥ 0.90.',
              }}
            />
          </div>

          <div className="mt-4 space-y-2.5">
            {STAGE_FUNNEL_STEPS.map((step) => (
              <div key={step.stage} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-[11px] font-semibold text-[#0D9488] dark:text-teal-400 w-12 shrink-0">
                      {step.dat}
                    </span>
                    <span className="truncate font-semibold text-slate-800 dark:text-slate-200">
                      {step.stage}
                    </span>
                  </div>
                  <div className="font-mono font-bold text-slate-900 tabular-nums dark:text-white shrink-0 ml-2">
                    {step.blocks} <span className="font-normal text-slate-500">({step.pctOfFarm.toFixed(1)}%)</span>
                  </div>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-[#0F3D2E] dark:bg-emerald-500 transition-all duration-300"
                    style={{ width: `${step.pctOfFarm}%` }}
                  />
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">{step.plainNote}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Anomaly Breakdown Bar Chart */}
        <div className="xl:col-span-6 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Anomaly Breakdown by Error Type (Click Any Bar to Filter)
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                1,597 total cell repairs — 77.5% came from Excel pest-date formula bugs
              </p>
            </div>
            <HelpPopover
              viewMode={viewMode}
              guide={{
                title: 'Anomaly Breakdown Chart',
                what: 'Counts every spreadsheet error caught by the cleaning engine, grouped by root cause.',
                why: 'Shows that almost 87% of errors were broken copy-paste Excel formulas (year-1900 dates and off-by-one rows), not bad fieldwork.',
                action: 'Click any bar or filter button below to see the exact before-and-after repair examples.',
              }}
            />
          </div>

          <div className="mt-4 h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={topAnomalyChart}
                layout="vertical"
                margin={{ top: 4, right: 28, left: 10, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={false} />
                <XAxis
                  type="number"
                  tick={{ fill: tickColor, fontSize: 11 }}
                  axisLine={{ stroke: gridStroke }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={150}
                  tick={{ fill: tickColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: darkMode ? '#0f172a' : '#ffffff',
                    borderColor: darkMode ? '#334155' : '#e2e8f0',
                    borderRadius: '10px',
                    fontSize: '12px',
                  }}
                  formatter={(v: number) => [`${v.toLocaleString()} cells repaired`, 'Repairs']}
                />
                <Bar
                  dataKey="count"
                  radius={[0, 6, 6, 0]}
                  barSize={22}
                  cursor="pointer"
                  onClick={(entry) => {
                    if (entry && entry.code) {
                      setSelectedRuleCode((prev) => (prev === entry.code ? null : entry.code));
                      setCatFilter('all');
                    }
                  }}
                >
                  {topAnomalyChart.map((d) => (
                    <Cell
                      key={d.code}
                      fill={selectedRuleCode === d.code ? '#0F3D2E' : d.color}
                      opacity={selectedRuleCode && selectedRuleCode !== d.code ? 0.45 : 1}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Clickable Category Filter Buttons */}
          <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3.5 dark:border-slate-800">
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 mr-1 dark:text-slate-400">
              <Filter className="h-3.5 w-3.5" />
              Filter:
            </span>
            {(Object.keys(CATEGORY_LABELS) as CategoryFilter[]).map((key) => {
              const active = !selectedRuleCode && catFilter === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setSelectedRuleCode(null);
                    setCatFilter(key);
                  }}
                  className={`whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[#0F3D2E] text-white dark:bg-emerald-600'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                  }`}
                >
                  {CATEGORY_LABELS[key]}
                </button>
              );
            })}
            {selectedRuleCode && (
              <button
                type="button"
                onClick={() => setSelectedRuleCode(null)}
                className="rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:bg-rose-950/60 dark:text-rose-300"
              >
                Clear Bar Filter ×
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Before vs. After Cell Repair Previewer */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Before vs. After Cell Repair Previewer
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Real examples from <span className="font-mono">QA_QC-Management_DNTY-UKMAC.xlsx</span> showing broken Excel inputs turned into analysis-ready data
            </p>
          </div>
          <HelpPopover
            viewMode={viewMode}
            guide={{
              title: 'Before vs. After Cell Repair Previewer',
              what: 'Shows side-by-side real cells from the field workbook before cleaning and after our deterministic rules repaired them.',
              why: 'Gives investors, agronomists, and reviewers transparent proof that no data was fabricated—only broken formulas and mismatched headers were fixed.',
              action: 'Switch to Data Science View in the top bar to also inspect exact rule codes and Excel coordinates.',
            }}
          />
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[740px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <th className="py-2.5 pr-4 font-semibold">Block / Cell</th>
                <th className="py-2.5 pr-4 font-semibold">Field</th>
                <th className="py-2.5 pr-4 font-semibold text-rose-700 dark:text-rose-400">
                  Raw Broken Excel Value
                </th>
                <th className="py-2.5 pr-4 font-semibold text-emerald-700 dark:text-emerald-400">
                  Cleaned Verified Output
                </th>
                <th className="py-2.5 font-semibold">Why It Matters</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {(filteredExamples.length > 0 ? filteredExamples : CELL_REPAIR_EXAMPLES).map((ex) => (
                <tr key={ex.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="py-3 pr-4 align-top">
                    <div className="font-mono font-bold text-slate-900 dark:text-white">
                      {ex.blockId}
                    </div>
                    <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {ex.cellRef}
                    </div>
                    {viewMode === 'technical' && (
                      <div className="mt-0.5 font-mono text-[10px] text-[#0D9488] dark:text-teal-400">
                        {ex.ruleCode}
                      </div>
                    )}
                  </td>
                  <td className="py-3 pr-4 align-top font-semibold text-slate-800 dark:text-slate-200">
                    {ex.fieldLabel}
                  </td>
                  <td className="py-3 pr-4 align-top">
                    <span className="inline-block rounded-md bg-rose-50 px-2 py-1 font-mono text-[11px] text-rose-800 dark:bg-rose-950/50 dark:text-rose-300">
                      {ex.rawValue}
                    </span>
                  </td>
                  <td className="py-3 pr-4 align-top">
                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-1 font-mono text-[11px] font-semibold text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                      <ArrowRight className="h-3 w-3 shrink-0" />
                      {ex.cleanedValue}
                    </span>
                  </td>
                  <td className="py-3 align-top text-slate-600 dark:text-slate-300 leading-relaxed">
                    {ex.whyItMatters}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Deterministic Rules Directory + Drag-and-Drop Upload */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Rule Catalog */}
        <div className="xl:col-span-8 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Active ETL Cleaning Rules ({filteredRules.length} shown)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {viewMode === 'technical'
                  ? 'Showing rule codes, cell coordinates, and exact deterministic handling actions'
                  : 'Plain-English summary of each automated check'}
              </p>
            </div>
          </div>

          <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
            {filteredRules.map((rule) => (
              <div key={rule.code} className="py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-900 dark:text-white">
                      {rule.plainTitle}
                    </span>
                    <span
                      className={`text-[11px] font-bold ${
                        rule.severity === 'HIGH'
                          ? 'text-rose-700 dark:text-rose-400'
                          : rule.severity === 'MEDIUM'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-teal-700 dark:text-teal-400'
                      }`}
                    >
                      · {rule.severity}
                    </span>
                  </div>
                  <div className="font-mono text-xs font-semibold text-slate-700 tabular-nums dark:text-slate-300">
                    {rule.affectedCells.toLocaleString()} cells · {rule.affectedBlocks} blocks
                  </div>
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {rule.plainExplanation}
                </p>
                {viewMode === 'technical' && (
                  <div className="mt-1.5 rounded-md bg-slate-50 px-2.5 py-1.5 font-mono text-[11px] text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
                    <span className="font-bold text-slate-900 dark:text-white">{rule.code}</span> · Cells: {rule.exampleCells} — {rule.technicalAction}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Drag-and-Drop Upload Zone */}
        <div className="xl:col-span-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Upload New Field Workbook
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Drop an updated `.xlsx` or `.csv` QA/QC sheet to validate &amp; re-clean
                </p>
              </div>
              <HelpPopover
                viewMode={viewMode}
                guide={{
                  title: 'Workbook Upload & Validation',
                  what: 'Accepts weekly field QA/QC spreadsheets to check for formula bugs and missing dates.',
                  why: 'In Offline Snapshot mode it gives instant simulated schema feedback; when connected to your FastAPI server it runs the full Python cleaning pipeline.',
                  action: 'Drag and drop any .xlsx or .csv file onto the dropzone to test validation.',
                }}
              />
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                handleFileSelected(e.dataTransfer.files?.[0]);
              }}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
              }}
              className={`mt-4 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
                dragOver
                  ? 'border-[#0D9488] bg-teal-50/50 dark:bg-teal-950/30'
                  : 'border-slate-300 bg-slate-50/70 hover:border-[#0F3D2E] dark:border-slate-700 dark:bg-slate-800/40 dark:hover:border-emerald-500'
              }`}
            >
              <Upload className="h-8 w-8 text-[#0F3D2E] dark:text-emerald-400" />
              <div className="mt-2.5 text-sm font-bold text-slate-900 dark:text-white">
                {uploading ? 'Running 15-Rule ETL Cleaner...' : 'Drop .xlsx or .csv here'}
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                or click to browse · {isLiveConnected ? 'POST /etl/upload-excel -> PostgreSQL' : 'Local 15-rule validation fallback'}
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={(e) => handleFileSelected(e.target.files?.[0])}
              />
            </div>

            {uploadReport && (
              <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 text-xs dark:border-emerald-800 dark:bg-emerald-950/40">
                <div className="flex items-center gap-2 font-bold text-emerald-800 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span className="truncate">{uploadReport.filename}</span>
                </div>
                <p className="mt-1.5 leading-relaxed text-slate-700 dark:text-slate-200">
                  {uploadReport.message}
                </p>
                <div className="mt-2 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  Checked at {uploadReport.checkedAt} · Target: {uploadReport.mode === 'postgresql' ? 'PostgreSQL (etl_audit_runs)' : 'Local Session'}
                </div>
              </div>
            )}
          </div>

          <div className="mt-5 rounded-lg bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
            <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
              <FileSpreadsheet className="h-3.5 w-3.5 text-[#0D9488]" />
              <span>Expected Sheet Format</span>
            </div>
            <p className="mt-1 leading-relaxed">
              Tab <span className="font-mono">D1. QAQC Raw Data</span> · 113 farm blocks across Zones 1–10 with 0–150 DAT columns.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
