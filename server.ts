import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import {
  COPILOT_GEMINI_TOOLS,
  COPILOT_RESPONSE_JSON_SCHEMA,
  CopilotStructuredResponseSchema,
  executeCopilotTool,
  formatStructuredResponseAsMarkdown,
  type CopilotModelCardSlice,
  type CopilotStructuredResponse,
  type CopilotToolRuntimeContext,
  type CopilotTruthSlice,
} from './src/lib/copilotTools.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

function loadJsonArtifact<T>(relPath: string): T {
  const fullPath = path.resolve(__dirname, relPath);
  const raw = fs.readFileSync(fullPath, 'utf-8');
  return JSON.parse(raw) as T;
}

const SERVER_TRUTH = loadJsonArtifact<CopilotTruthSlice>('public/artifacts/truth.json');
const SERVER_MODEL_CARD = loadJsonArtifact<CopilotModelCardSlice>('public/artifacts/model_card.json');

const app = express();
app.use(express.json({ limit: '2mb' }));

const geminiApiKey = process.env.GEMINI_API_KEY;
const ai = geminiApiKey
  ? new GoogleGenAI({
      apiKey: geminiApiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'red-sky-86-platform',
    geminiConfigured: Boolean(ai),
    dataHash: SERVER_TRUTH.data_hash,
    modelCardId: SERVER_MODEL_CARD.model_id,
    timestamp: new Date().toISOString(),
  });
});

interface CopilotMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface CopilotRequestBody {
  prompt?: string;
  history?: CopilotMessage[];
  context?: Record<string, unknown>;
}

function buildServerToolContext(clientContext?: Record<string, unknown>): CopilotToolRuntimeContext {
  const ctx = clientContext ?? {};
  return {
    truth: SERVER_TRUTH,
    modelCard: SERVER_MODEL_CARD,
    confidenceBand: typeof ctx.confidenceBand === 'string' ? ctx.confidenceBand : 'P50',
    activeWorkspace: typeof ctx.activeWorkspace === 'string' ? ctx.activeWorkspace : 'command',
    selectedZone: typeof ctx.selectedZone === 'number' ? ctx.selectedZone : null,
    zones: Array.isArray(ctx.zones) ? (ctx.zones as CopilotToolRuntimeContext['zones']) : [],
    blocks: Array.isArray(ctx.blocks) ? (ctx.blocks as CopilotToolRuntimeContext['blocks']) : [],
    cashflowTotals:
      ctx.cashflowTotals && typeof ctx.cashflowTotals === 'object'
        ? (ctx.cashflowTotals as CopilotToolRuntimeContext['cashflowTotals'])
        : undefined,
    sellingPriceGradeA: typeof ctx.sellingPriceGradeA === 'number' ? ctx.sellingPriceGradeA : undefined,
    stress:
      ctx.stress && typeof ctx.stress === 'object'
        ? (ctx.stress as CopilotToolRuntimeContext['stress'])
        : undefined,
    stage8:
      ctx.stage8 && typeof ctx.stage8 === 'object'
        ? (ctx.stage8 as CopilotToolRuntimeContext['stage8'])
        : undefined,
    weather:
      ctx.weather && typeof ctx.weather === 'object'
        ? (ctx.weather as CopilotToolRuntimeContext['weather'])
        : undefined,
    soilLabSummary: Array.isArray(ctx.soilLabSummary)
      ? (ctx.soilLabSummary as string[])
      : undefined,
    dataTrust:
      ctx.dataTrust && typeof ctx.dataTrust === 'object'
        ? (ctx.dataTrust as CopilotToolRuntimeContext['dataTrust'])
        : undefined,
    simulator:
      ctx.simulator && typeof ctx.simulator === 'object'
        ? (ctx.simulator as CopilotToolRuntimeContext['simulator'])
        : undefined,
  };
}

function extractStructuredJson(
  rawText: string | undefined,
  toolsCalled: string[]
): CopilotStructuredResponse | null {
  if (!rawText) return null;
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();
  try {
    const parsedJson = JSON.parse(cleaned);
    const validated = CopilotStructuredResponseSchema.safeParse({
      ...parsedJson,
      tools_called:
        Array.isArray(parsedJson?.tools_called) && parsedJson.tools_called.length > 0
          ? parsedJson.tools_called
          : toolsCalled,
    });
    return validated.success ? validated.data : null;
  } catch {
    return null;
  }
}

app.post('/api/copilot', async (req, res) => {
  const body = (req.body || {}) as CopilotRequestBody;
  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
  if (!prompt) {
    res.status(400).json({ error: 'Prompt is required.' });
    return;
  }

  if (!ai) {
    res.status(503).json({
      error: 'GEMINI_API_KEY_NOT_CONFIGURED',
      message: 'Server-side Gemini API key is not configured in this environment.',
    });
    return;
  }

  try {
    const toolContext = buildServerToolContext(body.context);
    const recentHistory = Array.isArray(body.history)
      ? body.history
          .slice(-6)
          .map(
            (m) =>
              `${m.role === 'user' ? 'User' : 'Copilot'}: ${String(m.content || '').slice(0, 500)}`
          )
          .join('\n')
      : '';

    const systemInstruction = [
      'You are the Grounded Red Sky 86 Agronomic, ML Governance & Treasury Copilot for Damnak Troyoeung (DNTY-UKMAC), Pursat, Cambodia.',
      'MANDATORY GROUNDING RULES:',
      '1. ALWAYS call one or more provided tools before quoting any numeric metric, block/zone detail, ML metric, cashflow figure, Stage 8 status, soil/weather metric, or QA/QC metric.',
      '2. NEVER invent metrics, sources, R², MAE, tonnes, blocks, zones, or prices not returned by a tool.',
      '3. When citing external WorldVeg trial metrics (Model 1/2/3 or WorldVeg transfer prior), ALWAYS state that they are "External benchmark (not reproduced here)".',
      '4. If a block ID or zone does not exist (found=false), if the user asks for secrets/API keys, or asks for ungrounded forecasts/fabricated citations, set refused=true and explain clearly.',
      '5. Respond strictly in JSON matching the configured schema, citing exact tool names in citations and tools_called.',
    ].join(' ');

    const userMessage = [
      recentHistory ? `RECENT CONVERSATION:\n${recentHistory}\n` : '',
      `USER QUESTION:\n${prompt}`,
    ]
      .filter(Boolean)
      .join('\n');

    const toolsCalled: string[] = [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const statelessSteps: any[] = [
      { type: 'user_input', content: [{ type: 'text', text: userMessage }] },
    ];

    let currentInteraction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      input: userMessage,
      system_instruction: systemInstruction,
      tools: COPILOT_GEMINI_TOOLS,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: COPILOT_RESPONSE_JSON_SCHEMA,
      },
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    for (let round = 0; round < 4; round++) {
      const steps = currentInteraction.steps ?? [];
      statelessSteps.push(...steps);

      const functionCalls = steps.filter(
        (step): step is Extract<typeof step, { type: 'function_call' }> =>
          step.type === 'function_call'
      );

      if (functionCalls.length === 0) break;

      const resultSteps = functionCalls.map((call) => {
        const exec = executeCopilotTool(
          call.name,
          (call.arguments as Record<string, unknown> | undefined) ?? {},
          toolContext
        );
        if (!toolsCalled.includes(exec.name)) toolsCalled.push(exec.name);
        return {
          type: 'function_result' as const,
          call_id: call.id,
          name: call.name,
          result: JSON.stringify(exec.result),
        };
      });

      statelessSteps.push(...resultSteps);

      currentInteraction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        input: statelessSteps as any,
        system_instruction: systemInstruction,
        tools: COPILOT_GEMINI_TOOLS,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: COPILOT_RESPONSE_JSON_SCHEMA,
        },
        generation_config: { thinking_level: 'low' },
        store: false,
      });
    }

    const rawOutput = currentInteraction.output_text?.trim();
    if (!rawOutput) {
      res.status(502).json({
        error: 'EMPTY_MODEL_RESPONSE',
        message: 'Gemini returned an empty response.',
      });
      return;
    }

    const structured =
      extractStructuredJson(rawOutput, toolsCalled) ?? {
        title: 'Red Sky 86 Grounded Response',
        summary: rawOutput,
        bullets: [],
        citations: toolsCalled.map((t) => `tool:${t}`),
        caveats: ['Response returned as unformatted text and wrapped locally.'],
        tools_called: toolsCalled,
        refused: false,
      };

    const reply = formatStructuredResponseAsMarkdown(structured);

    res.json({
      ok: true,
      mode: 'gemini-live',
      model: 'gemini-4-hydrogen',
      structured,
      reply,
      toolsCalled,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected Gemini API error';
    res.status(502).json({
      error: 'GEMINI_UPSTREAM_ERROR',
      message,
    });
  }
});

async function startServer() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Red Sky 86 Enterprise Platform server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
