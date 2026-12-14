import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import multer from 'multer';
import { GoogleGenAI } from '@google/genai';
import {
  GEMINI_PREBUILT_VOICES,
  GEMINI_TTS_MODELS,
  buildGeminiStyleInstruction,
  detectLanguageFromText,
  type GeminiTtsModel,
  type GeminiVoiceName,
  type ResolvedLanguage,
  type SpeakingPaceId,
  type SpeakingStyleId,
  type SupportedLanguage,
} from './src/shared/studioConfig.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

// Module-scope Gemini TTS client with mandatory v1beta apiVersion and User-Agent
function createTtsClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

let cachedTtsAi: GoogleGenAI | null = createTtsClient();

function getTtsClient(): GoogleGenAI | null {
  if (!cachedTtsAi) {
    cachedTtsAi = createTtsClient();
  }
  return cachedTtsAi;
}

function getElevenLabsKey(): string | null {
  const key = process.env.ELEVENLABS_API_KEY?.trim();
  if (!key) return null;
  return key;
}

const VALID_MODELS = new Set<GeminiTtsModel>([
  'gemini-3.8-flash-lite-tts',
  'gemini-3.8-flash-tts',
]);

const VALID_VOICES = new Set<GeminiVoiceName>(
  GEMINI_PREBUILT_VOICES.map((v) => v.id),
);

const VALID_LANGUAGES = new Set<SupportedLanguage>(['auto', 'ur', 'hi', 'en', 'ar']);

const VALID_STYLES = new Set<SpeakingStyleId>([
  'normal',
  'emotional',
  'serious',
  'dramatic',
  'inspirational',
  'storytelling',
  'documentary',
  'calm',
  'energetic',
  'news_presenter',
]);

const VALID_PACES = new Set<SpeakingPaceId>([
  'very_slow',
  'slow',
  'natural',
  'measured_fast',
  'energetic_fast',
]);

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/x-m4a',
  'audio/m4a',
  'audio/aac',
  'audio/flac',
]);

const VOICE_ID_PATTERN = /^[a-zA-Z0-9_-]{8,64}$/;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB per sample
    files: 5,
  },
  fileFilter: (_req, file, cb) => {
    const mime = (file.mimetype || '').toLowerCase().split(';')[0].trim();
    const ext = path.extname(file.originalname || '').toLowerCase();
    const validExt = ['.mp3', '.wav', '.m4a', '.webm', '.ogg', '.mp4', '.flac'].includes(ext);
    if (ALLOWED_AUDIO_MIMES.has(mime) || validExt) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported audio format. Please upload MP3, WAV, M4A, WebM, OGG, or FLAC audio.'));
    }
  },
});

interface StructuredApiError {
  status: number;
  code: string;
  error: string;
  retryable: boolean;
}

function classifyGeminiError(err: unknown): StructuredApiError {
  const rawMessage =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : 'Unexpected error while generating audio.';

  const upper = rawMessage.toUpperCase();

  if (
    upper.includes('API_KEY_INVALID') ||
    upper.includes('API KEY NOT VALID') ||
    upper.includes('PERMISSION_DENIED') ||
    upper.includes('401') ||
    upper.includes('403')
  ) {
    return {
      status: 403,
      code: 'INVALID_API_KEY',
      error:
        'Your Gemini API key was rejected or lacks permission. Please verify your GEMINI_API_KEY in AI Studio Settings > Secrets.',
      retryable: false,
    };
  }

  if (
    upper.includes('RESOURCE_EXHAUSTED') ||
    upper.includes('429') ||
    upper.includes('QUOTA') ||
    upper.includes('RATE LIMIT')
  ) {
    return {
      status: 429,
      code: 'QUOTA_EXCEEDED',
      error:
        'Gemini API rate limit or quota has been reached. Please wait a moment and try again, or check your billing quota in AI Studio Settings > Secrets.',
      retryable: true,
    };
  }

  if (upper.includes('NOT_FOUND') || upper.includes('404')) {
    return {
      status: 404,
      code: 'MODEL_NOT_FOUND',
      error:
        'The selected Gemini TTS model is currently unavailable for your API key. Try switching between Gemini 3.8 Flash Lite TTS and Gemini 3.8 Flash TTS.',
      retryable: false,
    };
  }

  if (
    upper.includes('FETCH FAILED') ||
    upper.includes('ENOTFOUND') ||
    upper.includes('ECONNRESET') ||
    upper.includes('ETIMEDOUT') ||
    upper.includes('NETWORK')
  ) {
    return {
      status: 503,
      code: 'NETWORK_ERROR',
      error: 'Unable to reach Google Gemini servers due to a network interruption. Please retry.',
      retryable: true,
    };
  }

  if (upper.includes('SAFETY') || upper.includes('BLOCKED')) {
    return {
      status: 400,
      code: 'CONTENT_BLOCKED',
      error: 'The audio generation request was blocked by content safety policies. Please review the text and try again.',
      retryable: false,
    };
  }

  return {
    status: 500,
    code: 'GENERATION_FAILED',
    error: `Audio generation failed: ${rawMessage}`,
    retryable: true,
  };
}

async function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function generateGeminiAudioChunk(params: {
  text: string;
  model: GeminiTtsModel;
  voiceName: GeminiVoiceName;
  styleDirective: string;
}): Promise<{ audioBase64: string; mimeType: string }> {
  const client = getTtsClient();
  if (!client) {
    throw Object.assign(new Error('MISSING_API_KEY'), { isMissingKey: true });
  }

  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await client.models.generateContent({
        model: params.model,
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: params.text,
                speechMetadata: {
                  style: params.styleDirective,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: params.voiceName,
              },
            },
          },
        },
      });

      const part = response.candidates?.[0]?.content?.parts?.find(
        (p) => p.inlineData?.data,
      );

      if (!part?.inlineData?.data) {
        throw new Error(
          'Gemini TTS returned an empty audio response. Try shortening the section or simplifying the voice instruction.',
        );
      }

      return {
        audioBase64: part.inlineData.data,
        mimeType: part.inlineData.mimeType || 'audio/wav',
      };
    } catch (err) {
      lastError = err;
      const classified = classifyGeminiError(err);
      if (classified.retryable && attempt < 2) {
        const delayMs = 900 * Math.pow(2, attempt);
        await sleep(delayMs);
        continue;
      }
      throw err;
    }
  }

  throw lastError;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // 1. Studio API Status (never leaks secrets)
  app.get('/api/status', (_req, res) => {
    res.json({
      geminiConfigured: Boolean(getTtsClient()),
      elevenLabsConfigured: Boolean(getElevenLabsKey()),
      geminiModels: GEMINI_TTS_MODELS,
      prebuiltVoices: GEMINI_PREBUILT_VOICES.map((v) => v.id),
    });
  });

  // 2. Gemini TTS Chunk Generation
  app.post('/api/tts/generate-chunk', async (req, res) => {
    try {
      const client = getTtsClient();
      if (!client) {
        return res.status(503).json({
          code: 'MISSING_API_KEY',
          error:
            'GEMINI_API_KEY is not configured on the server. Add your Gemini API key in AI Studio Settings > Secrets and reload.',
          retryable: false,
        });
      }

      const body = req.body ?? {};
      const text = typeof body.text === 'string' ? body.text.trim() : '';
      if (!text) {
        return res.status(400).json({
          code: 'EMPTY_TEXT',
          error: 'Please enter text before generating speech.',
          retryable: false,
        });
      }
      if (text.length > 4000) {
        return res.status(400).json({
          code: 'CHUNK_TOO_LARGE',
          error: 'Text chunk exceeds the 4,000-character per-request safety limit.',
          retryable: false,
        });
      }

      const model: GeminiTtsModel = VALID_MODELS.has(body.model)
        ? body.model
        : 'gemini-3.8-flash-lite-tts';
      const voiceName: GeminiVoiceName = VALID_VOICES.has(body.voiceName)
        ? body.voiceName
        : 'Charon';
      const requestedLanguage: SupportedLanguage = VALID_LANGUAGES.has(body.language)
        ? body.language
        : 'auto';
      const styleId: SpeakingStyleId = VALID_STYLES.has(body.style)
        ? body.style
        : 'documentary';
      const paceId: SpeakingPaceId = VALID_PACES.has(body.pace)
        ? body.pace
        : 'natural';
      const customInstruction =
        typeof body.customInstruction === 'string'
          ? body.customInstruction.trim().slice(0, 600)
          : '';

      const resolvedLanguage: ResolvedLanguage =
        requestedLanguage === 'auto'
          ? detectLanguageFromText(text)
          : requestedLanguage;

      const styleDirective = buildGeminiStyleInstruction({
        styleId,
        paceId,
        language: resolvedLanguage,
        customInstruction,
      });

      const result = await generateGeminiAudioChunk({
        text,
        model,
        voiceName,
        styleDirective,
      });

      return res.json({
        audioBase64: result.audioBase64,
        mimeType: result.mimeType,
        model,
        voiceName,
        detectedLanguage: resolvedLanguage,
      });
    } catch (err) {
      const classified = classifyGeminiError(err);
      return res.status(classified.status).json({
        code: classified.code,
        error: classified.error,
        retryable: classified.retryable,
      });
    }
  });

  // 3. Gemini Voice Preview (real TTS call)
  app.post('/api/tts/preview', async (req, res) => {
    try {
      const client = getTtsClient();
      if (!client) {
        return res.status(503).json({
          code: 'MISSING_API_KEY',
          error:
            'GEMINI_API_KEY is not configured. Configure it in AI Studio Settings > Secrets to preview voices.',
          retryable: false,
        });
      }

      const body = req.body ?? {};
      const voiceName: GeminiVoiceName = VALID_VOICES.has(body.voiceName)
        ? body.voiceName
        : 'Charon';
      const language: ResolvedLanguage =
        body.language === 'ur' ||
        body.language === 'hi' ||
        body.language === 'en' ||
        body.language === 'ar'
          ? body.language
          : 'ur';

      const profile =
        GEMINI_PREBUILT_VOICES.find((v) => v.id === voiceName) ??
        GEMINI_PREBUILT_VOICES[0];

      const styleDirective = buildGeminiStyleInstruction({
        styleId: profile.recommendedStyle,
        paceId: 'natural',
        language,
      });

      const result = await generateGeminiAudioChunk({
        text: profile.previewText[language],
        model: 'gemini-3.8-flash-lite-tts',
        voiceName,
        styleDirective,
      });

      return res.json({
        audioBase64: result.audioBase64,
        mimeType: result.mimeType,
        voiceName,
        language,
      });
    } catch (err) {
      const classified = classifyGeminiError(err);
      return res.status(classified.status).json({
        code: classified.code,
        error: classified.error,
        retryable: classified.retryable,
      });
    }
  });

  // 4. Custom Voice Cloning (Real ElevenLabs Instant Voice Cloning API)
  app.get('/api/custom-voices', async (_req, res) => {
    const apiKey = getElevenLabsKey();
    if (!apiKey) {
      return res.json({
        configured: false,
        voices: [],
      });
    }

    try {
      const upstream = await fetch('https://api.elevenlabs.io/v1/voices', {
        headers: {
          'xi-api-key': apiKey,
        },
      });

      if (!upstream.ok) {
        const errBody = await upstream.text();
        return res.status(upstream.status === 401 ? 403 : upstream.status).json({
          configured: true,
          code: upstream.status === 401 ? 'INVALID_ELEVENLABS_KEY' : 'CLONE_PROVIDER_ERROR',
          error:
            upstream.status === 401
              ? 'Your ELEVENLABS_API_KEY was rejected. Please verify it in AI Studio Settings > Secrets.'
              : `Could not load custom voices from ElevenLabs (${upstream.status}): ${errBody.slice(0, 180)}`,
          retryable: upstream.status >= 500 || upstream.status === 429,
        });
      }

      const data = (await upstream.json()) as {
        voices?: Array<{
          voice_id: string;
          name: string;
          category?: string;
          description?: string;
          preview_url?: string;
        }>;
      };

      const clonedVoices = (data.voices ?? [])
        .filter((v) => v.category === 'cloned' || v.category === 'professional')
        .map((v) => ({
          voiceId: v.voice_id,
          name: v.name,
          description: v.description || 'Personal custom voice',
          previewUrl: v.preview_url || '',
          category: v.category || 'cloned',
        }));

      return res.json({
        configured: true,
        voices: clonedVoices,
      });
    } catch (err) {
      return res.status(503).json({
        configured: true,
        code: 'NETWORK_ERROR',
        error:
          err instanceof Error
            ? `Failed to contact ElevenLabs API: ${err.message}`
            : 'Network error while fetching custom voices.',
        retryable: true,
      });
    }
  });

  // Create real reusable custom voice clone via ElevenLabs IVC
  app.post('/api/custom-voices/clone', (req, res) => {
    upload.array('files', 5)(req, res, async (uploadErr) => {
      if (uploadErr) {
        return res.status(400).json({
          code: 'UPLOAD_ERROR',
          error: uploadErr instanceof Error ? uploadErr.message : 'Invalid audio upload.',
          retryable: false,
        });
      }

      const apiKey = getElevenLabsKey();
      if (!apiKey) {
        return res.status(503).json({
          code: 'MISSING_ELEVENLABS_KEY',
          error:
            'Custom Voice Cloning requires an ElevenLabs API key (Starter plan or higher). Add ELEVENLABS_API_KEY in AI Studio Settings > Secrets to enable real voice cloning.',
          retryable: false,
        });
      }

      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const description =
        typeof req.body?.description === 'string'
          ? req.body.description.trim().slice(0, 300)
          : 'Created in Ashfaq AI Voice Studio';
      const consentConfirmed = req.body?.consentConfirmed === 'true';
      const removeNoise = req.body?.removeBackgroundNoise === 'true';
      const files = (req.files as Express.Multer.File[]) || [];

      if (!consentConfirmed) {
        return res.status(400).json({
          code: 'CONSENT_REQUIRED',
          error:
            'Explicit voice ownership or authorization consent is required before creating a voice clone.',
          retryable: false,
        });
      }

      if (!name || name.length < 2 || name.length > 80) {
        return res.status(400).json({
          code: 'INVALID_NAME',
          error: 'Please provide a custom voice name between 2 and 80 characters.',
          retryable: false,
        });
      }

      if (files.length === 0) {
        return res.status(400).json({
          code: 'MISSING_SAMPLE',
          error: 'Please record or upload at least one clear voice audio sample.',
          retryable: false,
        });
      }

      try {
        const formData = new FormData();
        formData.append('name', name);
        formData.append('description', description);
        formData.append('remove_background_noise', removeNoise ? 'true' : 'false');

        for (const file of files) {
          const safeFileName = (file.originalname || 'voice-sample.webm').replace(
            /[^a-zA-Z0-9._-]/g,
            '_',
          );
          const blob = new Blob([new Uint8Array(file.buffer)], {
            type: file.mimetype || 'audio/webm',
          });
          formData.append('files', blob, safeFileName);
        }

        const upstream = await fetch('https://api.elevenlabs.io/v1/voices/add', {
          method: 'POST',
          headers: {
            'xi-api-key': apiKey,
          },
          body: formData,
        });

        const responseText = await upstream.text();
        if (!upstream.ok) {
          let detail = responseText.slice(0, 220);
          try {
            const parsed = JSON.parse(responseText);
            if (parsed?.detail?.message) detail = parsed.detail.message;
            else if (typeof parsed?.detail === 'string') detail = parsed.detail;
          } catch {
            // Keep raw text snippet
          }
          return res.status(upstream.status).json({
            code:
              upstream.status === 401
                ? 'INVALID_ELEVENLABS_KEY'
                : upstream.status === 429
                  ? 'QUOTA_EXCEEDED'
                  : 'CLONE_FAILED',
            error: `ElevenLabs voice cloning failed: ${detail}`,
            retryable: upstream.status >= 500 || upstream.status === 429,
          });
        }

        const created = JSON.parse(responseText) as { voice_id: string };
        return res.json({
          voice: {
            voiceId: created.voice_id,
            name,
            description,
            category: 'cloned',
          },
        });
      } catch (err) {
        return res.status(503).json({
          code: 'NETWORK_ERROR',
          error:
            err instanceof Error
              ? `Network error while creating custom voice: ${err.message}`
              : 'Network error while creating custom voice.',
          retryable: true,
        });
      }
    });
  });

  // Rename custom cloned voice
  app.patch('/api/custom-voices/:voiceId', async (req, res) => {
    const apiKey = getElevenLabsKey();
    if (!apiKey) {
      return res.status(503).json({
        code: 'MISSING_ELEVENLABS_KEY',
        error: 'ELEVENLABS_API_KEY is not configured.',
        retryable: false,
      });
    }

    const { voiceId } = req.params;
    if (!VOICE_ID_PATTERN.test(voiceId)) {
      return res.status(400).json({
        code: 'INVALID_VOICE_ID',
        error: 'Invalid custom voice identifier.',
        retryable: false,
      });
    }

    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const description =
      typeof req.body?.description === 'string'
        ? req.body.description.trim().slice(0, 300)
        : undefined;

    if (!name || name.length < 2 || name.length > 80) {
      return res.status(400).json({
        code: 'INVALID_NAME',
        error: 'Voice name must be between 2 and 80 characters.',
        retryable: false,
      });
    }

    try {
      const formData = new FormData();
      formData.append('name', name);
      if (description !== undefined) {
        formData.append('description', description);
      }

      const upstream = await fetch(
        `https://api.elevenlabs.io/v1/voices/${encodeURIComponent(voiceId)}/edit`,
        {
          method: 'POST',
          headers: {
            'xi-api-key': apiKey,
          },
          body: formData,
        },
      );

      if (!upstream.ok) {
        const errText = await upstream.text();
        return res.status(upstream.status).json({
          code: 'RENAME_FAILED',
          error: `Could not rename voice (${upstream.status}): ${errText.slice(0, 180)}`,
          retryable: upstream.status >= 500,
        });
      }

      return res.json({ success: true, voiceId, name });
    } catch (err) {
      return res.status(503).json({
        code: 'NETWORK_ERROR',
        error:
          err instanceof Error ? err.message : 'Network error while renaming voice.',
        retryable: true,
      });
    }
  });

  // Delete custom cloned voice
  app.delete('/api/custom-voices/:voiceId', async (req, res) => {
    const apiKey = getElevenLabsKey();
    if (!apiKey) {
      return res.status(503).json({
        code: 'MISSING_ELEVENLABS_KEY',
        error: 'ELEVENLABS_API_KEY is not configured.',
        retryable: false,
      });
    }

    const { voiceId } = req.params;
    if (!VOICE_ID_PATTERN.test(voiceId)) {
      return res.status(400).json({
        code: 'INVALID_VOICE_ID',
        error: 'Invalid custom voice identifier.',
        retryable: false,
      });
    }

    try {
      const upstream = await fetch(
        `https://api.elevenlabs.io/v1/voices/${encodeURIComponent(voiceId)}`,
        {
          method: 'DELETE',
          headers: {
            'xi-api-key': apiKey,
          },
        },
      );

      if (!upstream.ok) {
        const errText = await upstream.text();
        return res.status(upstream.status).json({
          code: 'DELETE_FAILED',
          error: `Could not delete voice (${upstream.status}): ${errText.slice(0, 180)}`,
          retryable: upstream.status >= 500,
        });
      }

      return res.json({ success: true, voiceId });
    } catch (err) {
      return res.status(503).json({
        code: 'NETWORK_ERROR',
        error:
          err instanceof Error ? err.message : 'Network error while deleting voice.',
        retryable: true,
      });
    }
  });

  // Generate speech using a real ElevenLabs Custom Cloned Voice (returns real MP3)
  app.post('/api/custom-voices/generate-chunk', async (req, res) => {
    const apiKey = getElevenLabsKey();
    if (!apiKey) {
      return res.status(503).json({
        code: 'MISSING_ELEVENLABS_KEY',
        error:
          'ELEVENLABS_API_KEY is not configured. Configure it in AI Studio Settings > Secrets to generate speech with cloned voices.',
        retryable: false,
      });
    }

    const body = req.body ?? {};
    const voiceId = typeof body.voiceId === 'string' ? body.voiceId.trim() : '';
    const text = typeof body.text === 'string' ? body.text.trim() : '';

    if (!VOICE_ID_PATTERN.test(voiceId)) {
      return res.status(400).json({
        code: 'INVALID_VOICE_ID',
        error: 'Please select a valid custom voice.',
        retryable: false,
      });
    }

    if (!text) {
      return res.status(400).json({
        code: 'EMPTY_TEXT',
        error: 'Please enter text before generating speech.',
        retryable: false,
      });
    }

    if (text.length > 4000) {
      return res.status(400).json({
        code: 'CHUNK_TOO_LARGE',
        error: 'Text chunk exceeds 4,000 characters.',
        retryable: false,
      });
    }

    const clamp = (val: unknown, min: number, max: number, fallback: number) => {
      const n = Number(val);
      if (!Number.isFinite(n)) return fallback;
      return Math.min(max, Math.max(min, n));
    };

    const stability = clamp(body.stability, 0, 1, 0.5);
    const similarityBoost = clamp(body.similarityBoost, 0, 1, 0.78);
    const style = clamp(body.style, 0, 1, 0.25);
    const speed = clamp(body.speed, 0.7, 1.2, 1.0);

    try {
      const upstream = await fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
        {
          method: 'POST',
          headers: {
            'xi-api-key': apiKey,
            'Content-Type': 'application/json',
            Accept: 'audio/mpeg',
          },
          body: JSON.stringify({
            text,
            model_id: 'eleven_multilingual_v2',
            voice_settings: {
              stability,
              similarity_boost: similarityBoost,
              style,
              use_speaker_boost: true,
              speed,
            },
          }),
        },
      );

      if (!upstream.ok) {
        const errText = await upstream.text();
        let detail = errText.slice(0, 220);
        try {
          const parsed = JSON.parse(errText);
          if (parsed?.detail?.message) detail = parsed.detail.message;
          else if (typeof parsed?.detail === 'string') detail = parsed.detail;
        } catch {
          // keep snippet
        }
        return res.status(upstream.status).json({
          code:
            upstream.status === 401
              ? 'INVALID_ELEVENLABS_KEY'
              : upstream.status === 429
                ? 'QUOTA_EXCEEDED'
                : 'CLONE_GENERATION_FAILED',
          error: `Custom voice generation failed: ${detail}`,
          retryable: upstream.status >= 500 || upstream.status === 429,
        });
      }

      const arrayBuffer = await upstream.arrayBuffer();
      const base64Audio = Buffer.from(arrayBuffer).toString('base64');

      return res.json({
        audioBase64: base64Audio,
        mimeType: 'audio/mpeg',
        voiceId,
        detectedLanguage: detectLanguageFromText(text),
      });
    } catch (err) {
      return res.status(503).json({
        code: 'NETWORK_ERROR',
        error:
          err instanceof Error
            ? `Network error during custom voice generation: ${err.message}`
            : 'Network error during custom voice generation.',
        retryable: true,
      });
    }
  });

  // Mount Vite middleware in development or serve built dist/ in production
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
    console.log(`Ashfaq AI Voice Studio server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
