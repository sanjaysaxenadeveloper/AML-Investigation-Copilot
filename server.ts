import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function hasValidApiKey(): boolean {
  const key = process.env.GEMINI_API_KEY;
  return Boolean(key && key.trim().length > 0 && key.trim() !== 'MY_GEMINI_API_KEY');
}

function getAiClient(): GoogleGenAI {
  if (!hasValidApiKey()) {
    const err = new Error(
      'GEMINI_API_KEY is not configured. Attach an API key in AI Studio Settings > Secrets, or switch to Demo (Offline) Mode.'
    );
    (err as Error & { status?: number }).status = 403;
    throw err;
  }
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/llm/status', (_req, res) => {
    res.json({
      configured: hasValidApiKey(),
      serverTime: new Date().toISOString(),
    });
  });

  app.post('/api/llm/generate', async (req, res) => {
    const startedAt = Date.now();
    try {
      const ai = getAiClient();
      const {
        model = 'gemini-helium',
        systemInstruction,
        prompt,
        jsonSchema,
        seed = 42,
      } = req.body as {
        model?: string;
        systemInstruction?: string;
        prompt: string;
        jsonSchema?: Record<string, unknown>;
        seed?: number;
      };

      if (!prompt || typeof prompt !== 'string') {
        res.status(400).json({ error: 'Missing required string field: prompt' });
        return;
      }

      const isGemini4OrHelium =
        model.startsWith('gemini-4') || model === 'gemini-helium';

      const generationConfig: Record<string, unknown> = {
        seed: typeof seed === 'number' ? seed : 42,
      };
      if (isGemini4OrHelium) {
        generationConfig.thinking_level = 'low';
      }

      const createParams: Record<string, unknown> = {
        model,
        input: prompt,
        store: false,
        generation_config: generationConfig,
      };

      if (systemInstruction && typeof systemInstruction === 'string') {
        createParams.system_instruction = systemInstruction;
      }

      if (jsonSchema && typeof jsonSchema === 'object') {
        createParams.response_format = {
          type: 'text',
          mime_type: 'application/json',
          schema: jsonSchema,
        };
      }

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const interaction: any = await ai.interactions.create(createParams as any);

      let fullOutput = '';
      if (Array.isArray(interaction.steps)) {
        for (const step of interaction.steps) {
          if (step && step.type === 'model_output' && Array.isArray(step.content)) {
            for (const part of step.content) {
              if (part && part.type === 'text' && typeof part.text === 'string') {
                fullOutput += part.text;
              }
            }
          }
        }
      }
      if (!fullOutput && typeof interaction.output_text === 'string') {
        fullOutput = interaction.output_text;
      }

      const usage = interaction.usage || {};
      const inputTokens =
        Number(usage.input_tokens ?? usage.prompt_token_count ?? Math.ceil(prompt.length / 4));
      const outputTokens =
        Number(usage.output_tokens ?? usage.candidates_token_count ?? Math.ceil(fullOutput.length / 4));

      res.json({
        text: fullOutput,
        model,
        latencyMs: Date.now() - startedAt,
        inputTokens,
        outputTokens,
        totalTokens: inputTokens + outputTokens,
      });
    } catch (error: unknown) {
      const errObj = error as { status?: number; message?: string };
      const status =
        typeof errObj?.status === 'number' && errObj.status >= 400 && errObj.status < 600
          ? errObj.status
          : 500;
      const message =
        errObj?.message || 'Gemini Interactions API request failed on server.';
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/llm/embed', async (req, res) => {
    const startedAt = Date.now();
    try {
      const ai = getAiClient();
      const { model = 'gemini-embedding-2', texts } = req.body as {
        model?: string;
        texts: string[];
      };

      if (!Array.isArray(texts) || texts.length === 0) {
        res.status(400).json({ error: 'texts must be a non-empty array of strings' });
        return;
      }

      const vectors: number[][] = [];
      const batchSize = 32;
      for (let i = 0; i < texts.length; i += batchSize) {
        const slice = texts.slice(i, i + batchSize);
        const result = await ai.models.embedContent({
          model,
          contents: slice,
        });
        const embeddings = result.embeddings ?? [];
        for (const emb of embeddings) {
          vectors.push(Array.from(emb.values ?? []));
        }
      }

      const approxTokens = texts.reduce((acc, t) => acc + Math.ceil(t.length / 4), 0);
      res.json({
        embeddings: vectors,
        model,
        latencyMs: Date.now() - startedAt,
        totalTokens: approxTokens,
      });
    } catch (error: unknown) {
      const errObj = error as { status?: number; message?: string };
      const status =
        typeof errObj?.status === 'number' && errObj.status >= 400 && errObj.status < 600
          ? errObj.status
          : 500;
      const message =
        errObj?.message || 'Gemini Embedding API request failed on server.';
      res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AML Investigation Copilot server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
