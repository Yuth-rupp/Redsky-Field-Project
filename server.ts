import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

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
    const contextJson = JSON.stringify(body.context ?? {}, null, 2).slice(0, 14000);
    const recentHistory = Array.isArray(body.history)
      ? body.history
          .slice(-6)
          .map((m) => `${m.role === 'user' ? 'User' : 'Copilot'}: ${String(m.content || '').slice(0, 600)}`)
          .join('\n')
      : '';

    const systemInstruction = [
      'You are the Red Sky 86 Enterprise Agronomist, ML Data Scientist & Agribusiness Financial Copilot for the Damnak Troyoeung (DNTY), Pursat commercial chili operation in Cambodia (87.22 ha planted across 98/113 mapped blocks, 10 zones).',
      'Be crisp, quantitative, executive-ready, and grounded strictly in the live telemetry JSON provided.',
      'Cite exact numbers from the live context: Estate P50 forecast 466 t (P10–P90: 303–681 t, 5.34 t/ha mean), Next 7-day harvest 21.8 t, active Confidence Band (P10/P50/P90), active 3-Model Simulator block outputs, Stage 8 weigh-in verification metrics, cashflow USD/ROI/break-even, and Open-Meteo weather risk.',
      'Reference our 3-Model Chained ML architecture accurately: Model 1 Pod Weight (WorldVeg N=899, R²=0.97) → Model 2 Early 60-DAT Fruits (DNTY + NASA POWER N=66, R²=0.69) → Model 3 Selected Harvest Yield Tuned Extra Trees (Nested 5-Fold GroupKFold, Test R²=0.948, CV R²=0.9344, MAE 1,110 kg/ha, -82.3% vs baseline, 86.2% within ±1.5 t/ha).',
      'Always respect scientific honesty (Reality Check caveats): Model 3 is transferred from WorldVeg research trials, only 50.3% fall within ±15% relative error, Model 2 has N=66 small-sample variance, and SoilGrids flags regional acidity (pH 5.7–5.8) & 31–36% clay alongside DSSA RUPP Lab Fields A1/A2 (pH 7.11–7.16, Bray-II P 155–173 ppm).',
      'Structure answers with short clear headings and concise bullet points (under 240 words unless an investor brief is requested).',
    ].join(' ');

    const fullInput = [
      'LIVE FARM STATE CONTEXT (JSON):',
      contextJson,
      recentHistory ? `\nRECENT CONVERSATION:\n${recentHistory}` : '',
      `\nCURRENT QUESTION:\n${prompt}`,
    ]
      .filter(Boolean)
      .join('\n');

    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      input: fullInput,
      system_instruction: systemInstruction,
      generation_config: { thinking_level: 'low' },
      store: false,
    });

    const answer = interaction.output_text?.trim();
    if (!answer) {
      res.status(502).json({
        error: 'EMPTY_MODEL_RESPONSE',
        message: 'Gemini returned an empty response.',
      });
      return;
    }

    res.json({
      ok: true,
      mode: 'gemini-live',
      model: 'gemini-4-hydrogen',
      reply: answer,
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
      server: { middlewareMode: true },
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
