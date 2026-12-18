import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ShieldAlert,
} from 'lucide-react';
import { REALITY_CHECK_CAVEATS } from '../../data/scientificData';
import { useFarmState } from '../../hooks/useFarmState';

export const RealityCheckTab: React.FC = () => {
  const { stage8Metrics, estateHeadlines, navigateTo } = useFarmState();

  return (
    <div className="space-y-6">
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
                High research-trial R² (0.948 on WorldVeg genotype holdout) does not eliminate local field uncertainty. Until Stage 8 packhouse scale weights verify the 98 planted DNTY blocks, all financial and logistics plans should use the full P10–P90 band ({estateHeadlines.p10Tonnes}–{estateHeadlines.p90Tonnes} t) rather than P50 alone.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigateTo('blocks', 'stage8')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-amber-700"
          >
            Log Stage 8 Weigh-Ins ({stage8Metrics.weighedCount}/{stage8Metrics.totalPlanted})
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* 5 Statistical Caveats */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {REALITY_CHECK_CAVEATS.map((c, idx) => (
          <div
            key={c.id}
            className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]"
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
                    : 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300'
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
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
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
              className="flex flex-col justify-between rounded-xl bg-slate-50 p-4 dark:bg-slate-900/60"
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
                className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-700 dark:text-rose-400"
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
