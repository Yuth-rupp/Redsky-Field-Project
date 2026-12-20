import React, { useMemo } from 'react';
import {
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Crosshair,
  ShieldAlert,
} from 'lucide-react';
import { buildRealityCheckCaveats } from '../../data/scientificData';
import { useTruth } from '../../lib/useTruth';
import { useFarmState } from '../../hooks/useFarmState';
import type { DiagnosticPoint } from '../../utils/calculations';

interface DiagnosticTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: DiagnosticPoint }>;
}

const DiagnosticTooltip: React.FC<DiagnosticTooltipProps> = ({ active, payload }) => {
  const pt = payload?.find((p) => p.payload && 'blockId' in p.payload)?.payload;
  if (!active || !pt) return null;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-xl dark:border-slate-700 dark:bg-[#0f172a]">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-1.5 dark:border-slate-800">
        <span className="font-mono font-bold text-slate-900 dark:text-white">
          Block {pt.blockId}
        </span>
        <span className="rounded-full bg-[#EFF6FF] px-2 py-0.5 text-[10px] font-semibold text-[#256DB0] dark:bg-sky-500/20 dark:text-sky-300">
          Zone {pt.zone} · Cat {pt.category}
        </span>
      </div>
      <div className="mt-2 space-y-1 font-mono text-[11px] tabular-nums">
        <div className="flex justify-between gap-4">
          <span className="text-slate-500">Actual:</span>
          <span className="font-semibold text-slate-900 dark:text-white">
            {pt.actualKgHa.toLocaleString()} kg/ha
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-slate-500">Predicted:</span>
          <span className="font-semibold text-[#256DB0] dark:text-sky-300">
            {pt.predictedKgHa.toLocaleString()} kg/ha
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-slate-500">Residual:</span>
          <span
            className={`font-bold ${
              pt.absErrorPct <= 10
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {pt.residualKgHa >= 0 ? '+' : ''}
            {pt.residualKgHa.toLocaleString()} kg/ha ({pt.absErrorPct.toFixed(1)}%)
          </span>
        </div>
      </div>
    </div>
  );
};

export const RealityCheckTab: React.FC = () => {
  const { truth } = useTruth();
  const caveats = useMemo(() => buildRealityCheckCaveats(truth), [truth]);
  const {
    stage8Metrics,
    estateHeadlines,
    modelDiagnostics,
    setSelectedBlockDrawerId,
    navigateTo,
    darkMode,
  } = useFarmState();

  const auditStats = useMemo(() => {
    const pts = modelDiagnostics.points;
    if (pts.length === 0) {
      return {
        maeKgHa: 0,
        within10Pct: 0,
        topOutlier: null as DiagnosticPoint | null,
        catAPoints: [] as DiagnosticPoint[],
        catBPoints: [] as DiagnosticPoint[],
        domainMax: 12000,
      };
    }

    const maeKgHa = Math.round(
      pts.reduce((sum, p) => sum + Math.abs(p.residualKgHa), 0) / pts.length
    );
    const within10Count = pts.filter((p) => p.absErrorPct <= 10).length;
    const within10Pct = Number(((within10Count / pts.length) * 100).toFixed(1));
    const topOutlier = [...pts].sort(
      (a, b) => Math.abs(b.residualKgHa) - Math.abs(a.residualKgHa)
    )[0];

    const maxVal = Math.max(
      ...pts.map((p) => Math.max(p.actualKgHa, p.predictedKgHa)),
      9000
    );
    const domainMax = Math.ceil(maxVal / 1000) * 1000 + 500;

    return {
      maeKgHa,
      within10Pct,
      topOutlier,
      catAPoints: pts.filter((p) => p.category === 'A'),
      catBPoints: pts.filter((p) => p.category === 'B'),
      domainMax,
    };
  }, [modelDiagnostics.points]);

  const refBandLines = useMemo(() => {
    const step = Math.round(auditStats.domainMax / 5);
    return [0, step, step * 2, step * 3, step * 4, auditStats.domainMax].map((v) => ({
      actualKgHa: v,
      ideal: v,
      upper10: Math.round(v * 1.1),
      lower10: Math.round(v * 0.9),
    }));
  }, [auditStats.domainMax]);

  const gridStroke = darkMode ? '#1e293b' : '#e2e8f0';

  return (
    <div className="space-y-6">
      {/* Predicted vs. Actual Block Diagnostic Scatter + Outlier Inspector */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827] dark:shadow-none">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Predicted vs. Actual Block Residual Diagnostic ({truth.farm.planted_blocks} Planted DNTY Blocks)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Out-of-fold block residual scatter against the 45° perfect-fit diagonal and ±10% tolerance envelope. Click any outlier to inspect block biometrics.
            </p>
          </div>
          {auditStats.topOutlier && (
            <button
              type="button"
              onClick={() => setSelectedBlockDrawerId(auditStats.topOutlier!.blockId)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#D0F24B] px-3.5 py-1.5 text-xs font-semibold text-[#17242B] shadow-xs transition-colors hover:bg-[#c4e63b]"
            >
              <Crosshair className="h-3.5 w-3.5" />
              Inspect Outlier Block ({auditStats.topOutlier.blockId})
            </button>
          )}
        </div>

        {/* Summary Audit Strip */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-slate-100 bg-slate-50/80 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900/50">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Out-of-Fold Block MAE
            </div>
            <div className="mt-1 font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white">
              {auditStats.maeKgHa.toLocaleString()} kg/ha
            </div>
          </div>
          <div className="rounded-lg border border-slate-100 bg-slate-50/80 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900/50">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Within ±10% Tolerance Band
            </div>
            <div className="mt-1 font-mono text-base font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
              {auditStats.within10Pct}% of blocks
            </div>
          </div>
          <div className="rounded-lg border border-slate-100 bg-slate-50/80 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900/50">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Largest Residual Outlier
            </div>
            <div className="mt-1 font-mono text-base font-bold tabular-nums text-rose-600 dark:text-rose-400">
              {auditStats.topOutlier
                ? `${auditStats.topOutlier.blockId} (${auditStats.topOutlier.residualKgHa >= 0 ? '+' : ''}${auditStats.topOutlier.residualKgHa} kg/ha)`
                : 'None'}
            </div>
          </div>
        </div>

        {/* Scatter Plot */}
        <div className="mt-4 h-76">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart margin={{ top: 10, right: 18, left: 2, bottom: 6 }}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" stroke={gridStroke} />
              <XAxis
                type="number"
                dataKey="actualKgHa"
                name="Actual Yield"
                domain={[0, auditStats.domainMax]}
                tickFormatter={(v: number) => `${(v / 1000).toFixed(0)}t`}
                tick={{ fontSize: 11, fill: '#94a3b8' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                type="number"
                domain={[0, auditStats.domainMax]}
                tickFormatter={(v: number) => `${(v / 1000).toFixed(0)}t`}
                tick={{ fontSize: 11, fill: '#94a3b8' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip content={<DiagnosticTooltip />} />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              <Line
                data={refBandLines}
                dataKey="ideal"
                name="45° Perfect Fit (1:1)"
                stroke="#64748b"
                strokeDasharray="4 4"
                strokeWidth={1.6}
                dot={false}
              />
              <Line
                data={refBandLines}
                dataKey="upper10"
                name="+10% Tolerance"
                stroke="#059669"
                strokeDasharray="2 3"
                strokeWidth={1}
                dot={false}
              />
              <Line
                data={refBandLines}
                dataKey="lower10"
                name="-10% Tolerance"
                stroke="#059669"
                strokeDasharray="2 3"
                strokeWidth={1}
                dot={false}
              />
              <Scatter
                data={auditStats.catAPoints}
                dataKey="predictedKgHa"
                name="Cat A · Extra Trees"
                fill="#3085D2"
                fillOpacity={0.8}
                onClick={(pt: DiagnosticPoint) => {
                  if (pt?.blockId) setSelectedBlockDrawerId(pt.blockId);
                }}
                style={{ cursor: 'pointer' }}
              />
              <Scatter
                data={auditStats.catBPoints}
                dataKey="predictedKgHa"
                name="Cat B · Random Forest"
                fill="#059669"
                fillOpacity={0.85}
                onClick={(pt: DiagnosticPoint) => {
                  if (pt?.blockId) setSelectedBlockDrawerId(pt.blockId);
                }}
                style={{ cursor: 'pointer' }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Executive Governance Notice */}
      <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-5 dark:border-amber-900/50 dark:bg-amber-950/20">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-amber-950 dark:text-amber-200">
                Scientific Reality Check — Honest Statistical Governance
              </h2>
              <p className="mt-1 max-w-3xl text-xs leading-relaxed text-amber-900/80 dark:text-amber-200/80">
                High reported trial R² ({truth.external_benchmarks.model3_tuned_extra_trees.test_r2} on external WorldVeg genotype holdout, not reproduced here) does not eliminate local field uncertainty. Until Stage 8 packhouse scale weights verify the {truth.farm.planted_blocks} planted DNTY blocks, all financial and logistics plans should use the reconciled P10–P90 envelope ({Math.round(truth.reconciliation.reconciled.p10_tonnes)}–{Math.round(truth.reconciliation.reconciled.p90_tonnes)} t) rather than P50 alone.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigateTo('blocks', 'stage8')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-amber-700"
          >
            Log Stage 8 Weigh-Ins ({stage8Metrics.weighedCount}/{stage8Metrics.totalPlanted})
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* 5 Statistical Caveats */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {caveats.map((c, idx) => (
          <div
            key={c.id}
            className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827] dark:shadow-none"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-bold text-slate-400">
                CAVEAT 0{idx + 1}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  c.severity === 'Critical'
                    ? 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                    : c.severity === 'High'
                    ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
                    : 'bg-[#EFF6FF] text-[#256DB0] dark:bg-sky-500/15 dark:text-sky-300'
                }`}
              >
                <AlertTriangle className="h-3 w-3" />
                {c.severity} Priority
              </span>
            </div>
            <h3 className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
              {c.title}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {c.detail}
            </p>
            <div className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-700 dark:bg-slate-900/60 dark:text-slate-300">
              <span className="font-semibold text-slate-900 dark:text-white">Mitigation: </span>
              {c.mitigation}
            </div>
          </div>
        ))}
      </div>

      {/* 3-Step Operational Calibration Roadmap */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-[#111827] dark:shadow-none">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
          3-Step Model Calibration &amp; Local Retraining Roadmap
        </h2>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Path from WorldVeg transfer priors to a fully calibrated Damnak Troyoeung Red Sky 86 production ensemble.
        </p>
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
          {[
            {
              step: 'Step 01',
              title: 'Plan with P10–P90 Uncertainty Range',
              status: 'Active Today',
              done: true,
              desc: `Stress-test working capital, harvest labor, and buyer commitments across P10 (${estateHeadlines.p10Tonnes} t), P50 (${estateHeadlines.p50Tonnes} t), and P90 (${estateHeadlines.p90Tonnes} t) envelopes.`,
              ctaLabel: 'Open Cashflow Stress',
              action: () => navigateTo('cashflow', 'simulator'),
            },
            {
              step: 'Step 02',
              title: 'Log Stage 8 Packhouse Weigh-Ins',
              status: `${stage8Metrics.weighedCount} / 98 Weighed (${stage8Metrics.retrainingReadinessPct}% ready)`,
              done: stage8Metrics.weighedCount >= 30,
              desc: 'Capture scale-verified kg per block in Stage 8 to measure real MAE, signed bias, and P10–P90 empirical band coverage.',
              ctaLabel: 'Open Stage 8 Verification',
              action: () => navigateTo('blocks', 'stage8'),
            },
            {
              step: 'Step 03',
              title: 'Retrain Locally + Expand Soil Sampling',
              status: stage8Metrics.weighedCount >= 30 ? 'Ready to Trigger' : 'Requires ≥30 Blocks',
              done: false,
              desc: 'Fit local residual calibration on Red Sky 86 weigh-ins and add block-level soil pH/clay lab tests across Zones 3–10.',
              ctaLabel: 'Inspect Data Pipeline',
              action: () => navigateTo('data', 'pipeline'),
            },
          ].map((item) => (
            <div
              key={item.step}
              className="flex flex-col justify-between rounded-xl border border-slate-100 bg-slate-50/80 p-4 dark:border-slate-800/80 dark:bg-slate-900/60"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-bold text-slate-400">
                    {item.step}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      item.done
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                        : 'bg-slate-200/80 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {item.done && <CheckCircle2 className="h-3 w-3" />}
                    {item.status}
                  </span>
                </div>
                <h3 className="mt-2 text-sm font-semibold text-slate-900 dark:text-white">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {item.desc}
                </p>
              </div>
              <button
                type="button"
                onClick={item.action}
                className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#3085D2] hover:text-[#256DB0] dark:text-sky-400"
              >
                {item.ctaLabel}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
