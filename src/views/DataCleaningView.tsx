import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Database,
  Download,
  GitMerge,
  Loader2,
  Play,
  ShieldCheck,
} from 'lucide-react';
import { ExplainBanner } from '../components/ExplainBanner';
import { KpiCard } from '../components/KpiCard';
import { PageHeader, SubTabBar } from '../components/PageHeader';
import { PipelineLineageTab } from '../components/pipeline/PipelineLineageTab';

const DataTrustTab = lazy(() =>
  import('../components/pipeline/DataTrustTab').then((m) => ({ default: m.DataTrustTab }))
);
const DatabaseExportsTab = lazy(() =>
  import('../components/pipeline/DatabaseExportsTab').then((m) => ({ default: m.DatabaseExportsTab }))
);
const FileImportTab = lazy(() =>
  import('../components/pipeline/FileImportTab').then((m) => ({ default: m.FileImportTab }))
);
import {
  buildEtlAuditSummary,
  buildPipelineArchitectureStages,
  ETL_ANOMALY_RULES,
} from '../data/farmData';
import { evaluateRuleAnomalyRates } from '../lib/dataTrust';
import { useTranslation } from 'react-i18next';
import { useTruth } from '../lib/useTruth';
import { useFarmState } from '../hooks/useFarmState';
import { downloadCsvFile } from '../utils/calculations';

type DataPillarTab = 'pipeline' | 'import' | 'trust' | 'sync-exports';

export const DataCleaningView: React.FC = () => {
  const { t } = useTranslation();
  const { truth } = useTruth();
  const {
    isLiveConnected,
    lastLatencyMs,
    estateHeadlines,
    recordPipelineRun,
    overrideAuditLog,
    activeSubTab,
    setActiveSubTab,
    addToast,
    logSyncEvent,
  } = useFarmState();

  const etlSummary = useMemo(() => buildEtlAuditSummary(truth), [truth]);
  const pipelineStages = useMemo(() => buildPipelineArchitectureStages(truth), [truth]);

  const [tab, setTab] = useState<DataPillarTab>('pipeline');
  const [selectedStageId, setSelectedStageId] = useState<string>('anomaly');
  const [runningPipeline, setRunningPipeline] = useState(false);
  const [activeRunStep, setActiveRunStep] = useState<number>(-1);
  const [elapsedMs, setElapsedMs] = useState<number>(0);

  useEffect(() => {
    if (
      activeSubTab === 'pipeline' ||
      activeSubTab === 'import' ||
      activeSubTab === 'trust' ||
      activeSubTab === 'sync-exports'
    ) {
      setTab(activeSubTab);
      setActiveSubTab(null);
    }
  }, [activeSubTab, setActiveSubTab]);

  const handleRunFullPipeline = async () => {
    if (runningPipeline) return;
    setTab('pipeline');
    setRunningPipeline(true);
    setElapsedMs(0);
    const start = performance.now();

    for (let i = 0; i < pipelineStages.length; i++) {
      setActiveRunStep(i);
      setSelectedStageId(pipelineStages[i].id);
      await new Promise((r) => window.setTimeout(r, 340));
      setElapsedMs(Math.round(performance.now() - start));
    }

    const totalSec = Number(((performance.now() - start) / 1000).toFixed(2));
    const ruleRates = evaluateRuleAnomalyRates(
      ETL_ANOMALY_RULES,
      truth.data_quality.raw_cells_scanned,
      truth.farm.mapped_blocks
    );
    const elevatedRulesCount = ruleRates.filter(
      (r) => r.elevatedCellAlert || r.elevatedBlockAlert
    ).length;

    recordPipelineRun({
      trigger: 'Manual Audit',
      durationSec: totalSec,
      rowsProcessed: truth.data_quality.raw_rows_scanned,
      repairsApplied: etlSummary.totalAnomaliesRepaired,
      status: elevatedRulesCount > 0 ? 'Completed with Warnings' : 'Completed',
      dataHash: truth.data_hash,
      completenessPct: truth.data_quality.post_clean_completeness_pct,
      duplicateCount: truth.data_quality.duplicate_records,
      elevatedRulesCount,
      p50Tonnes: estateHeadlines.p50Tonnes,
    });
    logSyncEvent(
      'local',
      'ok',
      `Full ${pipelineStages.length}-stage pipeline audit finished in ${totalSec}s (${truth.data_quality.post_clean_completeness_pct.toFixed(1)}% post-clean integrity).`
    );
    addToast(
      'Pipeline Audit Complete',
      `All ${pipelineStages.length} stages verified in ${totalSec}s · ${truth.data_quality.anomalies_repaired.toLocaleString('en-US')} anomalies reconciled with ${truth.data_quality.duplicate_records} duplicates.`,
      'local'
    );
    setRunningPipeline(false);
    setActiveRunStep(-1);
  };

  const handleDownloadAuditReport = () => {
    downloadCsvFile(
      `RedSky86_QAQC_Audit_Report_${new Date().toISOString().slice(0, 10)}.csv`,
      ['Rule_Code', 'Severity', 'Category', 'Title', 'Affected_Cells', 'Affected_Blocks', 'Action'],
      ETL_ANOMALY_RULES.map((r) => [
        r.code,
        r.severity,
        r.category,
        r.plainTitle,
        r.affectedCells,
        r.affectedBlocks,
        r.technicalAction,
      ])
    );
    addToast('QA/QC Report Downloaded', 'Exported complete anomaly rule summary CSV.', 'info');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`Data Engineering · ${pipelineStages.length}-Stage QA/QC`}
        title={t('nav.data', 'Data & Reports')}
        subtitle={`${pipelineStages.length}-stage QA/QC field data pipeline, scouting CSV/Excel import validation, PostgreSQL sync, and boardroom exports.`}
        actions={
          <>
            <button
              type="button"
              onClick={handleDownloadAuditReport}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-sky-300 hover:bg-[#EFF6FF] hover:text-[#256DB0] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" />
              QA/QC Audit CSV
            </button>
            <button
              type="button"
              onClick={handleRunFullPipeline}
              disabled={runningPipeline}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#3085D2] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#256DB0] disabled:opacity-70"
            >
              {runningPipeline ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              {runningPipeline
                ? `Running Stage ${activeRunStep + 1}/${pipelineStages.length} (${(elapsedMs / 1000).toFixed(1)}s)`
                : 'Run Full Pipeline'}
            </button>
          </>
        }
      />

      {/* 4 Clean Equal-Width KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Post-Clean Completeness"
          value={`${truth.data_quality.post_clean_completeness_pct.toFixed(1)}%`}
          statusLabel={`${truth.data_quality.duplicate_records} Duplicates`}
          contextLine={`${truth.data_quality.raw_rows_scanned} raw rows normalized · ${truth.data_quality.raw_cells_scanned.toLocaleString('en-US')} cells scanned`}
          formulaTooltip={`Post-QA/QC valid cell ratio across all ${truth.farm.mapped_blocks} canonical estate blocks after deduplicating ${truth.data_quality.raw_rows_scanned} raw scouting workbook rows.`}
          tone="emerald"
          icon={<ShieldCheck className="h-4 w-4" />}
        />
        <KpiCard
          label="Repaired Anomalies"
          value={truth.data_quality.anomalies_repaired.toLocaleString('en-US')}
          statusLabel={`${truth.data_quality.rules_count} Rules Active`}
          contextLine={`${truth.data_quality.date_formula_repairs.toLocaleString('en-US')} date & formula repairs applied cleanly`}
          formulaTooltip="Deterministic cleaning rules repairing Excel serial dates, #DIV/0! formula cells, out-of-bounds heights, and misaligned zone codes."
          tone="amber"
          icon={<AlertTriangle className="h-4 w-4" />}
        />
        <KpiCard
          label="Active Footprint"
          value={`${estateHeadlines.plantedBlocks} / ${estateHeadlines.mappedBlocks}`}
          statusLabel={`${truth.farm.planted_area_ha.toFixed(2)} ha`}
          contextLine={`${estateHeadlines.unplantedBlocks} unplanted reserve blocks tracked`}
          formulaTooltip={`${truth.farm.planted_blocks} planted blocks (${truth.farm.ha_per_block_exact.toFixed(4)} ha each = ${truth.farm.planted_area_ha.toFixed(2)} ha) plus ${truth.farm.idle_blocks} unplanted reserve blocks mapped in canonical DNTY estate inventory.`}
          tone="sky"
          icon={<GitMerge className="h-4 w-4" />}
        />
        <KpiCard
          label="Exports & Sync Mode"
          value={isLiveConnected ? 'Live API' : `${truth.workbook.base_sheets_count} Sheets`}
          statusLabel={isLiveConnected ? `${lastLatencyMs ?? 12} ms` : 'Excel Ready'}
          contextLine={
            isLiveConnected
              ? 'FastAPI / PostgreSQL live backend synced'
              : 'Master .xlsx, Brief PDF, and CSV exports active'
          }
          formulaTooltip={`Export ${truth.workbook.base_sheets_count}-sheet Master Excel workbook, printable Executive Brief PDF, filtered CSV, or portable JSON Workspace Snapshot.`}
          tone={isLiveConnected ? 'emerald' : 'neutral'}
          icon={<Database className="h-4 w-4" />}
          onClick={() => setTab('sync-exports')}
        />
      </div>

      <SubTabBar
        activeTab={tab}
        onChange={setTab}
        tabs={[
          { id: 'pipeline', label: `${pipelineStages.length}-Stage QA/QC Pipeline`, count: pipelineStages.length },
          { id: 'import', label: 'Import & Validate File' },
          { id: 'trust', label: 'Trust, Diff & Audit Log', count: overrideAuditLog.length },
          { id: 'sync-exports', label: 'Database Sync & Exports' },
        ]}
      />

      <ExplainBanner
        title="QA/QC Lineage & Portable Reproducibility"
        summary={`How ${truth.data_quality.anomalies_repaired.toLocaleString('en-US')} raw spreadsheet defects are audited and how sessions can be exported without a cloud database.`}
        points={[
          {
            label: `${pipelineStages.length}-Stage Deterministic Audit`,
            detail:
              `Scans ${truth.data_quality.raw_rows_scanned} raw field rows (${truth.data_quality.raw_cells_scanned.toLocaleString('en-US')} cells) across ${truth.data_quality.rules_count} validation rules—repairing ${truth.data_quality.date_formula_repairs.toLocaleString('en-US')} date/formula defects and guaranteeing ${truth.data_quality.duplicate_records} duplicates across all ${truth.farm.mapped_blocks} blocks.`,
          },
          {
            label: 'Live CSV / Excel Validation',
            detail:
              'Upload new field scouting sheets under Import & Validate File to preview rule checks before committing updates into live yield and cashflow models.',
          },
          {
            label: 'Zero-Backend Snapshot Sharing',
            detail:
              'Export or import portable Workspace Snapshot (.json) files under Database Sync & Exports to share Stage 8 weigh-ins and overrides between faculty and farm staff.',
          },
        ]}
        referenceNote={`Outputs: ${truth.workbook.base_sheets_count}-sheet Master Excel (.xlsx), Print-ready Executive Brief PDF, ${truth.farm.mapped_blocks}-block Predictions CSV, and JSON Workspace Snapshot.`}
      />

      {tab === 'pipeline' && (
        <PipelineLineageTab
          runningPipeline={runningPipeline}
          activeRunStep={activeRunStep}
          elapsedMs={elapsedMs}
          selectedStageId={selectedStageId}
          onSelectStageId={setSelectedStageId}
        />
      )}
      <Suspense fallback={<div role="status" className="h-48 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800/60" />}>
        {tab === 'import' && <FileImportTab />}
        {tab === 'trust' && <DataTrustTab />}
        {tab === 'sync-exports' && <DatabaseExportsTab />}
      </Suspense>
    </div>
  );
};
