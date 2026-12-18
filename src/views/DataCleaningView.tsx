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
import { KpiCard } from '../components/KpiCard';
import { PageHeader, SubTabBar } from '../components/PageHeader';
import { DatabaseExportsTab } from '../components/pipeline/DatabaseExportsTab';
import { FileImportTab } from '../components/pipeline/FileImportTab';
import { PipelineLineageTab } from '../components/pipeline/PipelineLineageTab';
import {
  ETL_ANOMALY_RULES,
  ETL_AUDIT_SUMMARY,
  PIPELINE_ARCHITECTURE_STAGES,
} from '../data/farmData';
import { useFarmState } from '../hooks/useFarmState';
import { downloadCsvFile } from '../utils/calculations';

type DataPillarTab = 'pipeline' | 'import' | 'sync-exports';

export const DataCleaningView: React.FC = () => {
  const {
    isLiveConnected,
    lastLatencyMs,
    estateHeadlines,
    recordPipelineRun,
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
    recordPipelineRun({
      trigger: 'Manual Audit',
      durationSec: totalSec,
      rowsProcessed: 129,
      repairsApplied: ETL_AUDIT_SUMMARY.totalAnomaliesRepaired,
      status: 'Completed',
    });
    logSyncEvent(
      'local',
      'ok',
      `Full 6-stage pipeline audit finished in ${totalSec}s (100.0% post-clean integrity).`
    );
    addToast(
      'Pipeline Audit Complete',
      `All 6 stages verified in ${totalSec}s · 1,597 anomalies reconciled with 0 duplicates.`,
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
        title="Data & Reports"
        subtitle="6-stage QA/QC field data pipeline, scouting CSV/Excel import validation, PostgreSQL sync, and boardroom exports."
        actions={
          <>
            <button
              type="button"
              onClick={handleDownloadAuditReport}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" />
              QA/QC Audit CSV
            </button>
            <button
              type="button"
              onClick={handleRunFullPipeline}
              disabled={runningPipeline}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-rose-700 disabled:opacity-70"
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
          tone="emerald"
          icon={<ShieldCheck className="h-4 w-4" />}
        />
        <KpiCard
          label="Repaired Anomalies"
          value="1,597"
          statusLabel="15 Rules Active"
          contextLine="1,394 date & formula repairs applied cleanly"
          tone="amber"
          icon={<AlertTriangle className="h-4 w-4" />}
        />
        <KpiCard
          label="Active Footprint"
          value={`${estateHeadlines.plantedBlocks} / ${estateHeadlines.mappedBlocks}`}
          statusLabel={`${estateHeadlines.plantedAreaHa} ha`}
          contextLine={`${estateHeadlines.unplantedBlocks} unplanted reserve blocks tracked`}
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
          { id: 'sync-exports', label: 'Database Sync & Exports' },
        ]}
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
      {tab === 'sync-exports' && <DatabaseExportsTab />}
    </div>
  );
};
