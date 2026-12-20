import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  FlaskConical,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { ETL_ANOMALY_RULES } from '../data/farmData';
import type { CopilotChatMessage } from '../data/farmTypes';
import { useFarmState } from '../hooks/useFarmState';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { evaluateCopilotGoldenSuite, type CopilotEvalSummary } from '../lib/copilotEval';
import type { CopilotStructuredResponse } from '../lib/copilotTools';
import { evaluateRuleAnomalyRates } from '../lib/dataTrust';
import { useTruth } from '../lib/useTruth';
import { isStaticHostingEnvironment } from '../services/apiClient';
import {
  buildCopilotToolContext,
  generateStructuredCopilotFallback,
  type CopilotContextSnapshot,
} from '../utils/copilotFallback';

const STARTER_PROMPTS = [
  'Explain the forecast reconciliation between local method and transfer prior.',
  'What is the reproducible local LOZO R² and MAE vs naive baselines?',
  'Run a cashflow stress summary for my active confidence band and break-even price.',
  'Check Stage 8 harvest verification progress and QA/QC >2% anomaly status.',
];

export const CopilotDrawer: React.FC = () => {
  const { truth } = useTruth();
  const {
    copilotOpen,
    setCopilotOpen,
    activeWorkspace,
    selectedZoneNum,
    confidenceBand,
    cashflow,
    zones,
    enrichedBlocks,
    weather,
    telemetry,
    stress,
    params,
    soilAdjusted,
    simulatorInputs,
    simulatorOutput,
    stage8Metrics,
    estateHeadlines,
    pipelineRuns,
    overrideAuditLog,
  } = useFarmState();

  const drawerRef = useRef<HTMLDivElement>(null);
  useFocusTrap(drawerRef, copilotOpen, () => setCopilotOpen(false));

  const buildWelcomeContent = () =>
    `Ready to analyze Damnak Troyoeung (${truth.farm.site_code}) Red Sky 86 operations. Every answer queries verified tools across truth.json (${truth.reconciliation.reconciled.p50_tonnes.toLocaleString('en-US')} t reconciled P50 across ${truth.farm.planted_area_ha.toFixed(2)} ha), model_card.json, Stage 8 weigh-ins, Cashflow Stress, Soil/Weather, and QA/QC Data Trust.`;

  const [messages, setMessages] = useState<CopilotChatMessage[]>(() => [
    {
      id: 'welcome',
      role: 'assistant',
      content: buildWelcomeContent(),
      timestamp: new Date().toISOString(),
    },
  ]);

  useEffect(() => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === 'welcome'
          ? {
              ...m,
              content: `Ready to analyze Damnak Troyoeung (${truth.farm.site_code}) Red Sky 86 operations. Every answer queries verified tools across truth.json (${truth.reconciliation.reconciled.p50_tonnes.toLocaleString('en-US')} t reconciled P50 across ${truth.farm.planted_area_ha.toFixed(2)} ha), model_card.json, Stage 8 weigh-ins, Cashflow Stress, Soil/Weather, and QA/QC Data Trust.`,
            }
          : m
      )
    );
  }, [truth]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [evalSummary, setEvalSummary] = useState<CopilotEvalSummary | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const serverCopilotAvailableRef = useRef<boolean | null>(
    isStaticHostingEnvironment() ? false : null
  );

  const elevatedRulesCount = useMemo(
    () =>
      evaluateRuleAnomalyRates(
        ETL_ANOMALY_RULES,
        truth.data_quality.raw_cells_scanned,
        truth.farm.mapped_blocks
      ).filter((r) => r.elevatedCellAlert || r.elevatedBlockAlert).length,
    [truth]
  );

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading, copilotOpen]);

  if (!copilotOpen) return null;

  const buildSnapshot = (): CopilotContextSnapshot => ({
    truth,
    activeWorkspace,
    selectedZone: selectedZoneNum,
    confidenceBand,
    cashflow,
    zones,
    blocks: enrichedBlocks,
    weather,
    telemetry,
    stress,
    sellingPriceGradeA: params.sellingPriceGradeA,
    soilAdjusted,
    simulatorInputs,
    simulatorOutput,
    stage8Metrics,
    dataTrust: {
      elevatedRulesCount,
      overrideAuditCount: overrideAuditLog.length,
      pipelineRunCount: pipelineRuns.length,
    },
  });

  const buildServerContextPayload = () => {
    const toolCtx = buildCopilotToolContext(buildSnapshot());
    return {
      activeWorkspace: toolCtx.activeWorkspace,
      selectedZone: toolCtx.selectedZone,
      confidenceBand: toolCtx.confidenceBand,
      zones: toolCtx.zones,
      blocks: toolCtx.blocks,
      cashflowTotals: toolCtx.cashflowTotals,
      sellingPriceGradeA: toolCtx.sellingPriceGradeA,
      stress: toolCtx.stress,
      stage8: toolCtx.stage8,
      weather: toolCtx.weather,
      soilLabSummary: toolCtx.soilLabSummary,
      dataTrust: toolCtx.dataTrust,
      simulator: toolCtx.simulator,
    };
  };

  const appendGroundedFallback = (trimmed: string, notice: string) => {
    const { structured, reply } = generateStructuredCopilotFallback(trimmed, buildSnapshot());
    setMessages((prev) => [
      ...prev,
      {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: reply,
        timestamp: new Date().toISOString(),
        mode: 'analytical-fallback',
        notice,
        structured,
      },
    ]);
  };

  const handleRunGoldenEval = () => {
    const toolCtx = buildCopilotToolContext(buildSnapshot());
    const summary = evaluateCopilotGoldenSuite(toolCtx);
    setEvalSummary(summary);
  };

  const handleSend = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;

    const userMsg: CopilotChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    if (serverCopilotAvailableRef.current === false) {
      await new Promise((r) => window.setTimeout(r, 150));
      appendGroundedFallback(
        trimmed,
        'Grounded deterministic tools (standalone / static mode).'
      );
      setLoading(false);
      return;
    }

    try {
      const res = await fetch('/api/copilot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: trimmed,
          history: messages.slice(-6).map((m) => ({ role: m.role, content: m.content })),
          context: buildServerContextPayload(),
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      const data = contentType.includes('application/json') ? await res.json() : null;

      if (res.ok && data?.reply) {
        serverCopilotAvailableRef.current = true;
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            content: data.reply,
            timestamp: new Date().toISOString(),
            mode: 'gemini-live',
            structured: data.structured as CopilotStructuredResponse | undefined,
          },
        ]);
      } else {
        if (res.status === 404 || data?.error === 'GEMINI_API_KEY_NOT_CONFIGURED') {
          serverCopilotAvailableRef.current = false;
        }
        appendGroundedFallback(
          trimmed,
          data?.error === 'GEMINI_API_KEY_NOT_CONFIGURED'
            ? 'Grounded local tool engine (Gemini key not set in this environment).'
            : 'Grounded local tool engine.'
        );
      }
    } catch {
      serverCopilotAvailableRef.current = false;
      appendGroundedFallback(trimmed, 'Grounded local tool engine (offline mode).');
    } finally {
      setLoading(false);
    }
  };

  const renderBoldSegments = (text: string) => {
    const segments = text.split(/(\*\*[^*]+\*\*)/g);
    return segments.map((seg, sIdx) =>
      seg.startsWith('**') && seg.endsWith('**') ? (
        <strong key={sIdx} className="font-semibold text-slate-900 dark:text-white">
          {seg.slice(2, -2)}
        </strong>
      ) : (
        <React.Fragment key={sIdx}>{seg}</React.Fragment>
      )
    );
  };

  const renderStructuredCard = (s: CopilotStructuredResponse) => (
    <div className="space-y-2 text-xs leading-relaxed">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="font-bold text-slate-900 dark:text-white">{s.title}</div>
        {s.refused && (
          <span className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-300">
            <ShieldAlert className="h-2.5 w-2.5" />
            Refused · Policy Guard
          </span>
        )}
      </div>
      <p className="text-slate-700 dark:text-slate-200">{renderBoldSegments(s.summary)}</p>
      {s.bullets.length > 0 && (
        <ul className="space-y-1">
          {s.bullets.map((b, i) => (
            <li key={i} className="flex gap-2 pl-0.5 text-slate-700 dark:text-slate-300">
              <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#3085D2]" />
              <span>{renderBoldSegments(b)}</span>
            </li>
          ))}
        </ul>
      )}
      {s.caveats.length > 0 && (
        <div className="flex items-start gap-1.5 rounded-lg border border-amber-200/80 bg-amber-50/70 px-2.5 py-1.5 text-[11px] text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>{s.caveats.join(' · ')}</span>
        </div>
      )}
      {(s.tools_called.length > 0 || s.citations.length > 0) && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-200/80 pt-1.5 dark:border-slate-800">
          {s.tools_called.map((tool) => (
            <span
              key={tool}
              className="inline-flex items-center gap-1 rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-sky-800 dark:border-sky-500/30 dark:bg-sky-950/40 dark:text-sky-300"
            >
              <Wrench className="h-2.5 w-2.5" />
              {tool}
            </span>
          ))}
          {s.citations.map((c) => (
            <span
              key={c}
              className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            >
              {c}
            </span>
          ))}
        </div>
      )}
    </div>
  );

  const renderFormattedContent = (text: string) => {
    const lines = text.split('\n');
    return (
      <div className="space-y-1.5 text-xs leading-relaxed">
        {lines.map((line, idx) => {
          const trimmed = line.trim();
          if (!trimmed) return <div key={idx} className="h-1" />;
          if (trimmed.startsWith('### ')) {
            return (
              <div key={idx} className="pt-1 text-xs font-bold text-slate-900 dark:text-white">
                {trimmed.replace(/^###\s+/, '')}
              </div>
            );
          }
          const isBullet = trimmed.startsWith('- ') || trimmed.startsWith('* ');
          const cleanLine = isBullet ? trimmed.slice(2) : trimmed;
          return (
            <div key={idx} className={isBullet ? 'flex gap-2 pl-1' : ''}>
              {isBullet && <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#3085D2]" />}
              <span>{renderBoldSegments(cleanLine)}</span>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-xs">
      <div
        ref={drawerRef}
        className="flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#0D1422]"
        role="dialog"
        aria-modal="true"
        aria-label="Red Sky AI Agronomist & Financial Copilot"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#3085D2] text-white shadow-xs">
              <Bot className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Red Sky AI Copilot
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Grounded Function Calling · 8 Verified Tools
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleRunGoldenEval}
              title="Run 25-pair grounded evaluation suite"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-semibold text-slate-700 transition-colors hover:border-[#3085D2]/40 hover:bg-[#EFF6FF] hover:text-[#256DB0] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <FlaskConical className="h-3 w-3 text-[#3085D2]" />
              25-Pair Eval
            </button>
            <button
              type="button"
              onClick={() => {
                setEvalSummary(null);
                setMessages([
                  {
                    id: 'reset-welcome',
                    role: 'assistant',
                    content:
                      'Conversation cleared. Tool context remains synced with truth.json, model_card.json, and live farm telemetry.',
                    timestamp: new Date().toISOString(),
                  },
                ]);
              }}
              title="Clear chat"
              aria-label="Clear chat"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setCopilotOpen(false)}
              aria-label="Close copilot"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Live Context Strip */}
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 border-b border-slate-200 bg-slate-50 px-5 py-2 font-mono text-[11px] tabular-nums text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
          <span>Band: {confidenceBand}</span>
          <span>·</span>
          <span>
            P50: {estateHeadlines.p50Tonnes}t ({estateHeadlines.p10Tonnes}–{estateHeadlines.p90Tonnes}t)
          </span>
          <span>·</span>
          <span>Stage 8: {stage8Metrics.weighedCount}/{stage8Metrics.totalPlanted}</span>
          <span>·</span>
          <span>Net: ${(cashflow.totals.netCashflowUsd / 1000).toFixed(0)}k</span>
        </div>

        {/* Optional 25-Pair Golden Eval Diagnostics Strip */}
        {evalSummary && (
          <div className="border-b border-slate-200 bg-slate-50/90 px-5 py-3 text-xs dark:border-slate-800 dark:bg-slate-900/80">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                <CheckCircle2
                  className={`h-3.5 w-3.5 ${
                    evalSummary.failed === 0 ? 'text-emerald-600' : 'text-rose-600'
                  }`}
                />
                <span>
                  Golden Grounding Eval: {evalSummary.passed}/{evalSummary.total} PASS (
                  {evalSummary.passRatePct}%)
                </span>
              </div>
              <button
                type="button"
                onClick={() => setEvalSummary(null)}
                className="text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400"
              >
                Hide
              </button>
            </div>
            <div className="mt-2 max-h-32 space-y-1 overflow-y-auto pr-1 text-[10px]">
              {evalSummary.results.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between gap-2 rounded border border-slate-200 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-800/70"
                >
                  <span className="truncate font-mono text-slate-700 dark:text-slate-200">
                    {r.id} [{r.category}] {r.prompt}
                  </span>
                  <span
                    className={`shrink-0 font-mono font-bold ${
                      r.passed ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600'
                    }`}
                  >
                    {r.passed ? 'PASS' : 'FAIL'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Chat Stream */}
        <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto p-5">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[94%] rounded-xl px-3.5 py-2.5 ${
                  m.role === 'user'
                    ? 'bg-[#3085D2] text-xs text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-900/90 dark:text-slate-200'
                }`}
              >
                {m.role === 'user'
                  ? m.content
                  : m.structured
                    ? renderStructuredCard(m.structured)
                    : renderFormattedContent(m.content)}
              </div>
              {m.role === 'assistant' && m.mode && (
                <div className="mt-1 flex items-center gap-1.5 text-[10px] text-slate-400 dark:text-slate-500">
                  <Sparkles className="h-2.5 w-2.5" />
                  <span>
                    {m.mode === 'gemini-live'
                      ? 'Gemini Live Server AI (Tool-Grounded JSON)'
                      : m.notice || 'Grounded Local Tool Engine'}
                  </span>
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <div className="h-2 w-2 animate-bounce rounded-full bg-[#3085D2]" />
              <span>Executing grounded farm tools...</span>
            </div>
          )}

          {/* Starter Prompts */}
          {messages.length <= 2 && !loading && (
            <div className="space-y-2 pt-2">
              <div className="text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                Suggested Grounded Briefings
              </div>
              <div className="space-y-1.5">
                {STARTER_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => handleSend(q)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-xs text-slate-700 transition-colors hover:border-[#3085D2]/50 hover:bg-[#EFF6FF]/60 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300 dark:hover:border-[#3085D2]/60 dark:hover:bg-[#3085D2]/15"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Prompt Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend(input);
          }}
          className="border-t border-slate-200 p-4 dark:border-slate-800"
        >
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about LOZO metrics, blocks, Stage 8, cashflow, or QA/QC..."
              className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-900 outline-none focus:border-[#3085D2] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              disabled={!input.trim() || loading}
              aria-label="Send message"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#3085D2] text-white shadow-xs transition-colors hover:bg-[#256DB0] disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
