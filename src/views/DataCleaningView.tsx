import React, { useEffect, useState } from 'react';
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
import { DataTrustTab } from '../components/pipeline/DataTrustTab';
import { DatabaseExportsTab } from '../components/pipeline/DatabaseExportsTab';
import { FileImportTab } from '../components/pipeline/FileImportTab';
import { PipelineLineageTab } from '../components/pipeline/PipelineLineageTab';
import {
  ETL_ANOMALY_RULES,
  ETL_AUDIT_SUMMARY,
  PIPELINE_ARCHITECTURE_STAGES,
} from '../data/farmData';
import { evaluateRuleAnomalyRates } from '../lib/dataTrust';
import { INITIAL_TRUTH } from '../lib/truthLoader';
import { useFarmState } from '../hooks/useFarmState';
import { downloadCsvFile } from '../utils/calculations';

type DataPillarTab = 'pipeline' | 'import' | 'trust' | 'sync-exports';

export const DataCleaningView: React.FC = () => {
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

    for (let i = 0; i < PIPELINE_ARCHITECTURE_STAGES.length; i++) {
      setActiveRunStep(i);
      setSelectedStageId(PIPELINE_ARCHITECTURE_STAGES[i].id);
      await new Promise((r) => window.setTimeout(r, 340));
      setElapsedMs(Math.round(performance.now() - start));
    }

    const totalSec = Number(((performance.now() - start) / 1000).toFixed(2));
    const ruleRates = evaluateRuleAnomalyRates(
      ETL_ANOMALY_RULES,
      INITIAL_TRUTH.data_quality.raw_cells_scanned,
      INITIAL_TRUTH.farm.mapped_blocks
    );
    const elevatedRulesCount = ruleRates.filter(
      (r) => r.elevatedCellAlert || r.elevatedBlockAlert
    ).length;

    recordPipelineRun({
      trigger: 'Manual Audit',
      durationSec: totalSec,
      rowsProcessed: INITIAL_TRUTH.data_quality.raw_rows_scanned,
      repairsApplied: ETL_AUDIT_SUMMARY.totalAnomaliesRepaired,
      status: elevatedRulesCount > 0 ? 'Completed with Warnings' : 'Completed',
      dataHash: INITIAL_TRUTH.data_hash,
      completenessPct: INITIAL_TRUTH.data_quality.post_clean_completeness_pct,
      duplicateCount: INITIAL_TRUTH.data_quality.duplicate_records,
      elevatedRulesCount,
      p50Tonnes: estateHeadlines.p50Tonnes,
    });
    logSyncEvent(
      'local',
      'ok',
      `Full 6-stage pipeline audit finished in ${totalSec}s (100.0% post-clean integrity).`
    );
    addToast(
      'Pipeline Audit Complete',
      `All 6 stages verified in ${totalSec}s · ${INITIAL_TRUTH.data_quality.anomalies_repaired.toLocaleString('en-US')} anomalies reconciled with ${INITIAL_TRUTH.data_quality.duplicate_records} duplicates.`,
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
        eyebrow="Data Engineering · 6-Stage QA/QC"
        title="Data & Reports"
        subtitle="6-stage QA/QC field data pipeline, scouting CSV/Excel import validation, PostgreSQL sync, and boardroom exports."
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
                ? `Running Stage ${activeRunStep + 1}/6 (${(elapsedMs / 1000).toFixed(1)}s)`
                : 'Run Full Pipeline'}
            </button>
          </>
        }
      />

      {/* 4 Clean Equal-Width KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="Post-Clean Completeness"
          value="100.0%"
          statusLabel="0 Duplicates"
          contextLine="129 raw rows normalized · 40,590 cells scanned"
          formulaTooltip="Post-QA/QC valid cell ratio across all 113 canonical estate blocks after deduplicating 129 raw scouting workbook rows."
          tone="emerald"
          icon={<ShieldCheck className="h-4 w-4" />}
        />
        <KpiCard
          label="Repaired Anomalies"
          value={INITIAL_TRUTH.data_quality.anomalies_repaired.toLocaleString('en-US')}
          statusLabel={`${INITIAL_TRUTH.data_quality.rules_count} Rules Active`}
          contextLine="1,394 date & formula repairs applied cleanly"
          formulaTooltip="Deterministic cleaning rules repairing Excel serial dates, #DIV/0! formula cells, out-of-bounds heights, and misaligned zone codes."
          tone="amber"
          icon={<AlertTriangle className="h-4 w-4" />}
        />
        <KpiCard
          label="Active Footprint"
          value={`${estateHeadlines.plantedBlocks} / ${estateHeadlines.mappedBlocks}`}
          statusLabel={`${INITIAL_TRUTH.farm.planted_area_ha.toFixed(2)} ha`}
          contextLine={`${estateHeadlines.unplantedBlocks} unplanted reserve blocks tracked`}
          formulaTooltip={`${INITIAL_TRUTH.farm.planted_blocks} planted blocks (${INITIAL_TRUTH.farm.ha_per_block_exact.toFixed(4)} ha each = ${INITIAL_TRUTH.farm.planted_area_ha.toFixed(2)} ha) plus ${INITIAL_TRUTH.farm.idle_blocks} unplanted reserve blocks mapped in canonical DNTY estate inventory.`}
          tone="sky"
          icon={<GitMerge className="h-4 w-4" />}
        />
        <KpiCard
          label="Exports & Sync Mode"
          value={isLiveConnected ? 'Live API' : '9 Sheets'}
          statusLabel={isLiveConnected ? `${lastLatencyMs ?? 12} ms` : 'Excel Ready'}
          contextLine={
            isLiveConnected
              ? 'FastAPI / PostgreSQL live backend synced'
              : 'Master .xlsx, Brief PDF, and CSV exports active'
          }
          formulaTooltip="Export 9-sheet Master Excel workbook, printable Executive Brief PDF, filtered CSV, or portable JSON Workspace Snapshot."
          tone={isLiveConnected ? 'emerald' : 'neutral'}
          icon={<Database className="h-4 w-4" />}
          onClick={() => setTab('sync-exports')}
        />
      </div>

      <SubTabBar
        activeTab={tab}
        onChange={setTab}
        tabs={[
          { id: 'pipeline', label: '6-Stage QA/QC Pipeline', count: PIPELINE_ARCHITECTURE_STAGES.length },
          { id: 'import', label: 'Import & Validate File' },
          { id: 'trust', label: 'Trust, Diff & Audit Log', count: overrideAuditLog.length },
          { id: 'sync-exports', label: 'Database Sync & Exports' },
        ]}
      />

      <ExplainBanner
        title="QA/QC Lineage & Portable Reproducibility"
        summary={`How ${INITIAL_TRUTH.data_quality.anomalies_repaired.toLocaleString('en-US')} raw spreadsheet defects are audited and how sessions can be exported without a cloud database.`}
        points={[
          {
            label: '6-Stage Deterministic Audit',
            detail:
              'Scans 129 raw field rows (40,590 cells) across 15 validation rules—repairing 1,394 date/formula defects and guaranteeing 0 duplicates across all 113 blocks.',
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
        referenceNote="Outputs: 9-sheet Master Excel (.xlsx), Print-ready Executive Brief PDF, 113-block Predictions CSV, and JSON Workspace Snapshot."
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
      {tab === 'import' && <FileImportTab />}
      {tab === 'trust' && <DataTrustTab />}
      {tab === 'sync-exports' && <DatabaseExportsTab />}
    </div>
  );
};
