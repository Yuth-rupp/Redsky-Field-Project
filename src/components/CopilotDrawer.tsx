import React, { useEffect, useRef, useState } from 'react';
import { Bot, Send, Sparkles, Trash2, X } from 'lucide-react';
import type { CopilotChatMessage } from '../data/farmTypes';
import {
  FARM_P10_P90_HEADLINES,
  REALITY_CHECK_CAVEATS,
  ZONE_P10_P90_FORECASTS,
} from '../data/scientificData';
import { useFarmState } from '../hooks/useFarmState';
import { isStaticHostingEnvironment } from '../services/apiClient';
import { generateDeterministicCopilotReply } from '../utils/copilotFallback';

const STARTER_PROMPTS = [
  'Explain our P10 / P50 / P90 yield forecast and active 3-Model Simulator block.',
  'What are the key Scientific Reality Check caveats and Stage 8 readiness status?',
  'Run a risk summary for my current cashflow stress scenario and confidence band.',
  'Which zones have the highest yield gap and SoilGrids/DSSA interventions?',
];

export const CopilotDrawer: React.FC = () => {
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
  } = useFarmState();

  const [messages, setMessages] = useState<CopilotChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Ready to analyze Damnak Troyoeung (DNTY) Red Sky 86 operations. I have live context across the 3-Model Chained P10–P90 forecasts (466 t P50 · 303–681 t band across 87.22 ha), your active Simulator block, Stage 8 harvest weigh-ins, Cashflow Stress Engine, SoilGrids/DSSA chemistry, and Open-Meteo weather.',
      timestamp: new Date().toISOString(),
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  // Skip /api/copilot automatically on static hosting (e.g., Vercel) so zero 404/503 console errors occur.
  const serverCopilotAvailableRef = useRef<boolean | null>(
    isStaticHostingEnvironment() ? false : null
  );

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading, copilotOpen]);

  if (!copilotOpen) return null;

  const buildCompactContext = () => ({
    activeWorkspace,
    selectedZone: selectedZoneNum,
    confidenceBand,
    estateHeadlines,
    estateP10P90Headlines: FARM_P10_P90_HEADLINES,
    zoneP10P90Forecasts: ZONE_P10_P90_FORECASTS,
    stage8Verification: stage8Metrics,
    activeSimulator: {
      inputs: simulatorInputs,
      outputs: {
        climateMode: simulatorOutput.climateMode,
        model1PodWeightG: simulatorOutput.model1PodWeightG,
        model2FruitsPerPlant: simulatorOutput.model2FruitsPerPlant,
        model2IsManual: simulatorOutput.model2IsManual,
        p10Tonnes: simulatorOutput.p10Tonnes,
        p50Tonnes: simulatorOutput.p50Tonnes,
        p90Tonnes: simulatorOutput.p90Tonnes,
        p10NetProfitUsd: simulatorOutput.p10NetProfitUsd,
        p50NetProfitUsd: simulatorOutput.p50NetProfitUsd,
        p90NetProfitUsd: simulatorOutput.p90NetProfitUsd,
      },
    },
    realityCheckCaveats: REALITY_CHECK_CAVEATS.map((c) => `${c.title}: ${c.mitigation}`),
    totals: cashflow.totals,
    sellingPriceGradeA: params.sellingPriceGradeA,
    soilAdjusted,
    stress,
    weather: weather.current,
    telemetry,
    zones: zones.map((z) => ({
      zone: z.zone,
      category: z.category,
      status: z.statusLabel,
      activeHarvestTonnes: z.activeHarvestTonnes,
      yieldPerHaTonnes: z.yieldPerHaTonnes,
      avgSurvivalPct: z.avgSurvivalPct,
      avgMktFruits: z.avgMktFruits,
      idleBlocks: z.idleBlocks,
      grossRevenueUsd: z.grossRevenueUsd,
    })),
    highPestBlocks: enrichedBlocks
      .filter((b) => b.pestRiskLevel === 'High')
      .slice(0, 8)
      .map((b) => ({
        id: b.id,
        zone: b.zone,
        pestRiskScore: b.pestRiskScore,
        survivalPct: b.effectiveSurvivalPct,
        harvestKg: b.effectiveHarvestKg,
      })),
  });

  const buildFallbackCtx = () => ({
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
  });

  const appendAnalyticalFallback = (trimmed: string, notice: string) => {
    const fallbackReply = generateDeterministicCopilotReply(trimmed, buildFallbackCtx());
    setMessages((prev) => [
      ...prev,
      {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: fallbackReply,
        timestamp: new Date().toISOString(),
        mode: 'analytical-fallback',
        notice,
      },
    ]);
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

    // Zero-error client-side path for static hosts or when server proxy is unavailable
    if (serverCopilotAvailableRef.current === false) {
      await new Promise((r) => window.setTimeout(r, 180));
      appendAnalyticalFallback(
        trimmed,
        'Answered via local analytical engine (static deployment mode).'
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
          context: buildCompactContext(),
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
          },
        ]);
      } else {
        if (res.status === 404 || data?.error === 'GEMINI_API_KEY_NOT_CONFIGURED') {
          serverCopilotAvailableRef.current = false;
        }
        appendAnalyticalFallback(
          trimmed,
          data?.error === 'GEMINI_API_KEY_NOT_CONFIGURED'
            ? 'Answered via local analytical engine (Gemini server key not active in this environment).'
            : 'Answered via local analytical engine.'
        );
      }
    } catch {
      serverCopilotAvailableRef.current = false;
      appendAnalyticalFallback(
        trimmed,
        'Answered via local analytical engine (standalone client mode).'
      );
    } finally {
      setLoading(false);
    }
  };

  // Safe formatted markdown-like rendering without dangerouslySetInnerHTML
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
          const segments = cleanLine.split(/(\*\*[^*]+\*\*)/g);
          return (
            <div key={idx} className={isBullet ? 'flex gap-2 pl-1' : ''}>
              {isBullet && <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-rose-500" />}
              <span>
                {segments.map((seg, sIdx) =>
                  seg.startsWith('**') && seg.endsWith('**') ? (
                    <strong key={sIdx} className="font-semibold text-slate-900 dark:text-white">
                      {seg.slice(2, -2)}
                    </strong>
                  ) : (
                    <React.Fragment key={sIdx}>{seg}</React.Fragment>
                  )
                )}
              </span>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-xs">
      <div
        className="flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#0D1422]"
        role="dialog"
        aria-modal="true"
        aria-label="Red Sky AI Agronomist & Financial Copilot"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-600 text-white">
              <Bot className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Red Sky AI Copilot
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Agronomist &amp; Treasury Intelligence · Live State Linked
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() =>
                setMessages([
                  {
                    id: 'reset-welcome',
                    role: 'assistant',
                    content:
                      'Conversation cleared. Live context synced with your current farm state and stress scenario.',
                    timestamp: new Date().toISOString(),
                  },
                ])
              }
              title="Clear chat"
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

        {/* Chat Stream */}
        <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto p-5">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[92%] rounded-xl px-3.5 py-2.5 ${
                  m.role === 'user'
                    ? 'bg-rose-600 text-xs text-white'
                    : 'border border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-900/90 dark:text-slate-200'
                }`}
              >
                {m.role === 'user' ? m.content : renderFormattedContent(m.content)}
              </div>
              {m.role === 'assistant' && m.mode && (
                <div className="mt-1 flex items-center gap-1.5 text-[10px] text-slate-400 dark:text-slate-500">
                  <Sparkles className="h-2.5 w-2.5" />
                  <span>
                    {m.mode === 'gemini-live'
                      ? 'Gemini Live Server AI'
                      : m.notice || 'Local Analytical Engine'}
                  </span>
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <div className="h-2 w-2 animate-bounce rounded-full bg-rose-500" />
              <span>Analyzing live farm metrics...</span>
            </div>
          )}

          {/* Starter Prompts */}
          {messages.length <= 2 && !loading && (
            <div className="space-y-2 pt-2">
              <div className="text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                Suggested Executive Briefings
              </div>
              <div className="space-y-1.5">
                {STARTER_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => handleSend(q)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-xs text-slate-700 transition-colors hover:border-rose-300 hover:bg-rose-50/40 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300 dark:hover:border-rose-800 dark:hover:bg-rose-950/30"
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
              placeholder="Ask about yield gaps, cashflow risk, soil lab..."
              className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-900 outline-none focus:border-rose-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              disabled={!input.trim() || loading}
              aria-label="Send message"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-600 text-white transition-colors hover:bg-rose-700 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
