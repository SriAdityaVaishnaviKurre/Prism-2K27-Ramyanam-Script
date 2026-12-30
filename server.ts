import crypto from "crypto";
import dotenv from "dotenv";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === "production";

// Shared client for text/script parsing
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: { "User-Agent": "aistudio-build" },
  },
});

// Dedicated v1beta client for Gemini 3.8 TTS
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: { "User-Agent": "aistudio-build" },
  },
});

// Server-side audio cache directory so generated dialogue clips are instant on replay
const CACHE_DIR = path.resolve("/tmp", "prism2k27-ramayanam-tts-cache");
try {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
} catch {
  // Ignore if tmpfs creation fails; in-memory cache still operates
}

const memoryAudioCache = new Map<string, { data: string; mimeType: string }>();

const ALLOWED_CHARACTER_IDS = new Set([
  "rama",
  "sita",
  "lakshmana",
  "ravana",
  "hanuman",
  "dasharatha",
  "kaikeyi",
  "surpanakha",
  "maricha",
  "jatayu",
  "vibhishana",
  "manthara",
]);

// Hardened spoken-dialogue direction injected into every TTS call
const SPOKEN_DIALOGUE_GUARD =
  "STRICT PERFORMANCE RULE: Normal realistic human speaking voice in clear Andhra Telugu ONLY, like an actor delivering natural conversational dialogue in a Telugu movie or stage play. Do NOT sing, do NOT chant, do NOT recite poetry, do NOT use rhythmic or lyrical cadence, do NOT add background music or instruments. Natural human pauses, subtle breathing, clear everyday Telugu pronunciation.";

const FALLBACK_VOICES = new Set(["Puck", "Charon", "Kore", "Fenrir", "Zephyr"]);

interface TtsRequestBody {
  characterId?: string;
  speakerName?: string;
  voice?: string;
  fallbackVoice?: string;
  voicePersona?: string;
  emotion?: string;
  text?: string;
  pauseMs?: number;
}

function getCacheKey(payload: Required<Pick<TtsRequestBody, "characterId" | "voice" | "voicePersona" | "emotion" | "text">>): string {
  return crypto
    .createHash("sha256")
    .update(`${payload.characterId}|${payload.voice}|${payload.voicePersona}|${payload.emotion}|${payload.text}`)
    .digest("hex");
}

function getFriendlyErrorMessage(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (lower.includes("api_key_invalid") || lower.includes("permission_denied") || lower.includes("403")) {
    return {
      status: 403,
      message: "Gemini API key was rejected. Please verify the API key configured in Settings > Secrets.",
    };
  }
  if (lower.includes("resource_exhausted") || lower.includes("429") || lower.includes("quota")) {
    return {
      status: 429,
      message: "Voice generation quota limit reached briefly. Please wait a moment and try again, or check your billing-enabled key in Settings > Secrets.",
    };
  }
  if (lower.includes("not_found") || lower.includes("404")) {
    return {
      status: 404,
      message: `Requested speech model was unavailable on v1beta: ${raw}`,
    };
  }
  return {
    status: 500,
    message: raw || "Unable to generate Telugu speech audio for this line.",
  };
}

async function synthesizeWithGeminiTts(params: {
  text: string;
  voice: string;
  stylePrompt: string;
}): Promise<{ data: string; mimeType: string }> {
  const interaction = await audioAi.interactions.create({
    model: "gemini-3.8-flash-tts",
    input: [
      {
        type: "text",
        text: params.text,
        annotations: [
          {
            type: "speech_metadata",
            style: params.stylePrompt,
          },
        ],
      },
    ],
    response_format: { type: "audio" },
    generation_config: {
      speech_config: [
        {
          language: "te-IN",
          voice: params.voice,
        },
      ],
    },
    store: false,
  });

  const audio = interaction.output_audio;
  if (!audio?.data) {
    throw new Error("Speech model returned no audio output for this line.");
  }

  return {
    data: audio.data,
    mimeType: audio.mime_type || "audio/wav",
  };
}

async function synthesizeWithRetryAndFallback(params: {
  text: string;
  primaryVoice: string;
  fallbackVoice: string;
  stylePrompt: string;
}): Promise<{ data: string; mimeType: string; usedVoice: string }> {
  let activeVoice = params.primaryVoice;
  const maxAttempts = 3;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const result = await synthesizeWithGeminiTts({
        text: params.text,
        voice: activeVoice,
        stylePrompt: params.stylePrompt,
      });
      return { ...result, usedVoice: activeVoice };
    } catch (err) {
      lastError = err;
      const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();

      // If a secondary voice name isn't accepted, immediately retry with the locked core fallback voice
      if (
        activeVoice !== params.fallbackVoice &&
        !FALLBACK_VOICES.has(activeVoice) &&
        (msg.includes("voice") || msg.includes("invalid_argument") || msg.includes("400"))
      ) {
        activeVoice = params.fallbackVoice;
        continue;
      }

      // Exponential backoff on rate limit or transient errors
      if (
        attempt < maxAttempts &&
        (msg.includes("429") || msg.includes("resource_exhausted") || msg.includes("503") || msg.includes("500") || msg.includes("fetch failed"))
      ) {
        const delayMs = Math.min(4000, 700 * Math.pow(2, attempt - 1));
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        continue;
      }
      break;
    }
  }

  throw lastError;
}

const app = express();
app.use(express.json({ limit: "2mb" }));

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, hasKey: Boolean(process.env.GEMINI_API_KEY) });
});

app.post("/api/tts/line", async (req, res) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(500).json({
      error: "GEMINI_API_KEY is not configured in the server environment.",
    });
    return;
  }

  const body = (req.body ?? {}) as TtsRequestBody;
  const characterId = String(body.characterId || "").trim().toLowerCase();
  const voice = String(body.voice || "Charon").trim();
  const fallbackVoice = FALLBACK_VOICES.has(String(body.fallbackVoice || ""))
    ? String(body.fallbackVoice)
    : "Charon";
  const voicePersona = String(body.voicePersona || "").trim();
  const emotion = String(body.emotion || "Natural conversational delivery").trim();
  const text = String(body.text || "").trim();

  if (!ALLOWED_CHARACTER_IDS.has(characterId)) {
    res.status(400).json({ error: "Invalid character identifier. Only the 12 cast voices are permitted." });
    return;
  }
  if (!text) {
    res.status(400).json({ error: "Dialogue text is required." });
    return;
  }
  if (text.length > 2200) {
    res.status(400).json({ error: "Dialogue line is too long for a single synthesis request. Split it into shorter lines." });
    return;
  }

  const cacheKey = getCacheKey({ characterId, voice, voicePersona, emotion, text });

  // Check memory cache first
  const memHit = memoryAudioCache.get(cacheKey);
  if (memHit) {
    res.json({
      audioBase64: memHit.data,
      mimeType: memHit.mimeType,
      cached: true,
    });
    return;
  }

  // Check disk cache second
  const cacheFilePath = path.join(CACHE_DIR, `${cacheKey}.json`);
  try {
    if (fs.existsSync(cacheFilePath)) {
      const parsed = JSON.parse(fs.readFileSync(cacheFilePath, "utf-8")) as {
        data: string;
        mimeType: string;
      };
      memoryAudioCache.set(cacheKey, parsed);
      res.json({
        audioBase64: parsed.data,
        mimeType: parsed.mimeType,
        cached: true,
      });
      return;
    }
  } catch {
    // Cache read error — proceed to synthesize fresh audio
  }

  const stylePrompt = `${voicePersona} Current acting emotion: ${emotion}. ${SPOKEN_DIALOGUE_GUARD}`;

  try {
    const result = await synthesizeWithRetryAndFallback({
      text,
      primaryVoice: voice,
      fallbackVoice,
      stylePrompt,
    });

    const entry = { data: result.data, mimeType: result.mimeType };
    memoryAudioCache.set(cacheKey, entry);
    try {
      fs.writeFileSync(cacheFilePath, JSON.stringify(entry), "utf-8");
    } catch {
      // Non-fatal disk cache write failure
    }

    res.json({
      audioBase64: result.data,
      mimeType: result.mimeType,
      usedVoice: result.usedVoice,
      cached: false,
    });
  } catch (err) {
    const friendly = getFriendlyErrorMessage(err);
    res.status(friendly.status).json({ error: friendly.message });
  }
});

// Parse a pasted raw Telugu screenplay into structured scenes & lines without altering dialogue
app.post("/api/script/parse", async (req, res) => {
  if (!process.env.GEMINI_API_KEY) {
    res.status(500).json({ error: "GEMINI_API_KEY is not configured in the server environment." });
    return;
  }

  const rawScript = String(req.body?.rawScript || "").trim();
  if (!rawScript) {
    res.status(400).json({ error: "Please paste a Telugu Ramayanam script to parse." });
    return;
  }

  if (rawScript.length > 60000) {
    res.status(400).json({ error: "Script exceeds 60,000 characters. Import one or a few scenes at a time." });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      system_instruction:
        "You are a faithful screenplay formatter. Convert the user's supplied Telugu Ramayanam script into structured JSON scenes and spoken dialogue lines. " +
        "CRITICAL RULES: " +
        "1. Preserve every single Telugu dialogue word EXACTLY verbatim. Never skip, shorten, rewrite, translate, or summarize any dialogue. " +
        "2. Do NOT invent any new characters or narrator. Map speaker names strictly to one of these 12 character IDs: rama, sita, lakshmana, ravana, hanuman, dasharatha, kaikeyi, surpanakha, maricha, jatayu, vibhishana, manthara. " +
        "3. Assign a brief realistic acting emotion note in English for each line (e.g. 'Calm and reassuring', 'Furious and commanding', 'Quiet sorrow with natural pause').",
      input: rawScript,
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            scenes: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  title: { type: "string" },
                  teluguTitle: { type: "string" },
                  lines: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        characterId: { type: "string" },
                        emotion: { type: "string" },
                        text: { type: "string" },
                      },
                      required: ["characterId", "emotion", "text"],
                    },
                  },
                },
                required: ["title", "lines"],
              },
            },
          },
          required: ["scenes"],
        },
      },
    });

    const jsonText = interaction.output_text?.trim() || '{"scenes":[]}';
    const parsed = JSON.parse(jsonText);
    res.json(parsed);
  } catch (err) {
    const friendly = getFriendlyErrorMessage(err);
    res.status(friendly.status).json({ error: friendly.message });
  }
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`PRISM 2K27 Ramayanam server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
