import express from 'express';
import path from 'path';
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
} from '../shared/studioConfig.js';

const ELEVENLABS_API_BASE = 'https://api.elevenlabs.io/v1';

// Module-scope Gemini TTS client cache keyed by presence so runtime env updates work cleanly
let cachedTtsAi: GoogleGenAI | null = null;
let cachedGeminiKeyLen = 0;

function getTtsClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    cachedTtsAi = null;
    cachedGeminiKeyLen = 0;
    return null;
  }
  if (!cachedTtsAi || cachedGeminiKeyLen !== apiKey.length) {
    cachedTtsAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedGeminiKeyLen = apiKey.length;
  }
  return cachedTtsAi;
}

function getElevenLabsKey(): string | null {
  const key = process.env.ELEVENLABS_API_KEY?.trim();
  if (!key || key === 'MY_ELEVENLABS_API_KEY') return null;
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
    fileSize: 10 * 1024 * 1024, // 10 MB per sample (client compresses for Vercel 4.5 MB cap)
    files: 5,
  },
  fileFilter: (_req, file, cb) => {
    const mime = (file.mimetype || '').toLowerCase().split(';')[0].trim();
    const ext = path.extname(file.originalname || '').toLowerCase();
    const validExt = ['.mp3', '.wav', '.m4a', '.webm', '.ogg', '.mp4', '.flac'].includes(ext);
    if (ALLOWED_AUDIO_MIMES.has(mime) || validExt) {
      cb(null, true);
    } else {
      cb(
        new Error(
          'Unsupported audio format. Please upload MP3, WAV, M4A, WebM, OGG, or FLAC audio.',
        ),
      );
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
        'Your Gemini API key was rejected or lacks permission. Verify GEMINI_API_KEY in your environment variables.',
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
        'Gemini API rate limit or quota has been reached. Wait a moment and retry, or check your billing quota.',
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
      error:
        'The audio generation request was blocked by content safety policies. Please review the text and try again.',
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

function parseElevenLabsDetail(rawText: string): { detailMessage: string; detailStatus?: string } {
  if (!rawText) {
    return { detailMessage: 'Empty response from ElevenLabs.' };
  }
  try {
    const parsed = JSON.parse(rawText);
    if (parsed?.detail && typeof parsed.detail === 'object') {
      return {
        detailMessage: parsed.detail.message || JSON.stringify(parsed.detail).slice(0, 260),
        detailStatus: parsed.detail.status,
      };
    }
    if (typeof parsed?.detail === 'string') {
      return { detailMessage: parsed.detail };
    }
    if (typeof parsed?.message === 'string') {
      return { detailMessage: parsed.message };
    }
  } catch {
    // Fall back to sanitized snippet
  }
  return { detailMessage: rawText.replace(/<[^>]+>/g, ' ').trim().slice(0, 240) };
}

function classifyElevenLabsHttpError(
  status: number,
  rawText: string,
  actionLabel: string,
): { httpStatus: number; code: string; error: string; retryable: boolean } {
  const { detailMessage, detailStatus } = parseElevenLabsDetail(rawText);
  const lower = `${detailStatus || ''} ${detailMessage}`.toLowerCase();

  if (
    lower.includes('missing the permission') ||
    lower.includes('missing_permissions')
  ) {
    return {
      httpStatus: 403,
      code: 'MISSING_ELEVENLABS_PERMISSION',
      error: `Your ElevenLabs API key is valid but missing a required permission: ${detailMessage}. Enable voices_read, voices_write, user_read, and text_to_speech on your key in ElevenLabs.`,
      retryable: false,
    };
  }

  if (status === 402 || lower.includes('payment_required') || lower.includes('free users cannot')) {
    return {
      httpStatus: 402,
      code: 'ELEVENLABS_PLAN_REQUIRED',
      error: `ElevenLabs plan restriction (HTTP 402): ${detailMessage}`,
      retryable: false,
    };
  }

  if (status === 401 || lower.includes('invalid_api_key') || lower.includes('unauthorized')) {
    return {
      httpStatus: 401,
      code: 'INVALID_ELEVENLABS_KEY',
      error: `ElevenLabs rejected ELEVENLABS_API_KEY (HTTP 401): ${detailMessage}`,
      retryable: false,
    };
  }

  if (status === 403 || lower.includes('can_not_use_instant_voice_cloning')) {
    return {
      httpStatus: 403,
      code: 'ELEVENLABS_PERMISSION_DENIED',
      error: `ElevenLabs permission or plan restriction (HTTP 403): ${detailMessage}`,
      retryable: false,
    };
  }

  if (status === 429 || lower.includes('quota_exceeded') || lower.includes('rate_limit')) {
    return {
      httpStatus: 429,
      code: 'QUOTA_EXCEEDED',
      error: `ElevenLabs quota or rate limit reached (HTTP 429): ${detailMessage}`,
      retryable: true,
    };
  }

  return {
    httpStatus: status >= 400 && status < 600 ? status : 502,
    code: detailStatus ? detailStatus.toUpperCase() : 'ELEVENLABS_API_ERROR',
    error: `${actionLabel} failed (HTTP ${status}): ${detailMessage}`,
    retryable: status >= 500 || status === 429,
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
        await sleep(900 * Math.pow(2, attempt));
        continue;
      }
      throw err;
    }
  }

  throw lastError;
}

export function createApiApp(): express.Express {
  const app = express();
  app.set('trust proxy', 1);

  // Guard against hosts that pre-parse req.body before invoking Express
  const jsonParser = express.json({ limit: '4mb' });
  app.use((req, res, next) => {
    if (
      req.body &&
      typeof req.body === 'object' &&
      !Buffer.isBuffer(req.body) &&
      Object.keys(req.body).length > 0
    ) {
      return next();
    }
    return jsonParser(req, res, next);
  });

  // 1b. Secure Gemini TTS Live Connection Diagnostic Endpoint
  app.get('/api/tts/diagnostics', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const runtime = process.env.VERCEL ? 'vercel' : 'node';
    const vercelEnv = process.env.VERCEL_ENV || null;
    const checkedAt = new Date().toISOString();
    const client = getTtsClient();

    if (!client) {
      return res.status(200).json({
        secretConfigured: false,
        connected: false,
        httpStatus: 0,
        runtime,
        vercelEnv,
        model: 'gemini-3.8-flash-lite-tts',
        audioBytes: 0,
        error:
          runtime === 'vercel'
            ? 'GEMINI_API_KEY is not set in this Vercel environment. Add it in Vercel Project Settings > Environment Variables for Production and Preview, then redeploy.'
            : 'GEMINI_API_KEY is not set on the server. Add it in AI Studio Settings > Secrets.',
        checkedAt,
      });
    }

    try {
      const sample = await generateGeminiAudioChunk({
        text: 'السلام علیکم۔',
        model: 'gemini-3.8-flash-lite-tts',
        voiceName: 'Charon',
        styleDirective: 'Natural, clear Urdu greeting.',
      });
      const audioBytes = Buffer.from(sample.audioBase64, 'base64').byteLength;
      return res.status(200).json({
        secretConfigured: true,
        connected: audioBytes > 44,
        httpStatus: 200,
        runtime,
        vercelEnv,
        model: 'gemini-3.8-flash-lite-tts',
        audioBytes,
        error: null,
        checkedAt,
      });
    } catch (err) {
      const classified = classifyGeminiError(err);
      return res.status(200).json({
        secretConfigured: true,
        connected: false,
        httpStatus: classified.status,
        runtime,
        vercelEnv,
        model: 'gemini-3.8-flash-lite-tts',
        audioBytes: 0,
        error: classified.error,
        checkedAt,
      });
    }
  });

  // 1. Studio API Status (never returns or logs secrets)
  app.get('/api/status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      geminiConfigured: Boolean(getTtsClient()),
      elevenLabsConfigured: Boolean(getElevenLabsKey()),
      runtime: process.env.VERCEL ? 'vercel' : 'node',
      vercelEnv: process.env.VERCEL_ENV || null,
      geminiModels: GEMINI_TTS_MODELS,
      prebuiltVoices: GEMINI_PREBUILT_VOICES.map((v) => v.id),
    });
  });

  // 2. Secure ElevenLabs API Connection Diagnostic Endpoint
  app.get('/api/custom-voices/diagnostics', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const apiKey = getElevenLabsKey();
    const runtime = process.env.VERCEL ? 'vercel' : 'node';
    const vercelEnv = process.env.VERCEL_ENV || null;
    const checkedAt = new Date().toISOString();

    if (!apiKey) {
      return res.status(200).json({
        secretConfigured: false,
        connected: false,
        httpStatus: 0,
        runtime,
        vercelEnv,
        providerError:
          runtime === 'vercel'
            ? 'ELEVENLABS_API_KEY is not set in this Vercel environment. Add it in Vercel Project Settings > Environment Variables for Production and Preview, then redeploy.'
            : 'ELEVENLABS_API_KEY is not set on the server. Add it in AI Studio Settings > Secrets.',
        subscription: null,
        voicesSummary: null,
        checkedAt,
      });
    }

    try {
      const [subRes, voicesRes] = await Promise.all([
        fetch(`${ELEVENLABS_API_BASE}/user/subscription`, {
          headers: { 'xi-api-key': apiKey, Accept: 'application/json' },
        }),
        fetch(`${ELEVENLABS_API_BASE}/voices`, {
          headers: { 'xi-api-key': apiKey, Accept: 'application/json' },
        }),
      ]);

      const [subText, voicesText] = await Promise.all([
        subRes.text(),
        voicesRes.text(),
      ]);

      let subscription: {
        tier: string | null;
        status: string | null;
        canUseInstantVoiceCloning: boolean | null;
        voiceSlotsUsed: number | null;
        voiceLimit: number | null;
        characterCount: number | null;
        characterLimit: number | null;
      } | null = null;

      let subscriptionNote: string | null = null;
      if (subRes.ok) {
        try {
          const j = JSON.parse(subText);
          subscription = {
            tier: typeof j.tier === 'string' ? j.tier : null,
            status: typeof j.status === 'string' ? j.status : null,
            canUseInstantVoiceCloning:
              typeof j.can_use_instant_voice_cloning === 'boolean'
                ? j.can_use_instant_voice_cloning
                : null,
            voiceSlotsUsed:
              typeof j.voice_slots_used === 'number' ? j.voice_slots_used : null,
            voiceLimit: typeof j.voice_limit === 'number' ? j.voice_limit : null,
            characterCount:
              typeof j.character_count === 'number' ? j.character_count : null,
            characterLimit:
              typeof j.character_limit === 'number' ? j.character_limit : null,
          };
        } catch {
          subscriptionNote = 'Could not parse subscription response.';
        }
      } else {
        const parsed = parseElevenLabsDetail(subText);
        subscriptionNote = `Subscription check returned HTTP ${subRes.status}: ${parsed.detailMessage}`;
      }

      let voicesSummary: {
        totalVoices: number;
        customVoiceCount: number;
        categories: Record<string, number>;
      } | null = null;

      let providerError: string | null = null;
      if (voicesRes.ok) {
        const j = JSON.parse(voicesText) as {
          voices?: Array<{ category?: string }>;
        };
        const list = j.voices ?? [];
        const categories: Record<string, number> = {};
        let customVoiceCount = 0;
        for (const v of list) {
          const cat = v.category || 'unknown';
          categories[cat] = (categories[cat] || 0) + 1;
          if (cat !== 'premade') customVoiceCount++;
        }
        voicesSummary = {
          totalVoices: list.length,
          customVoiceCount,
          categories,
        };
        // If voices succeeded but subscription lacked scoped user_read permission, surface note non-fatally
        if (!subRes.ok && subscriptionNote) {
          providerError = subscriptionNote;
        }
      } else {
        const parsed = parseElevenLabsDetail(voicesText);
        providerError = `ElevenLabs /v1/voices returned HTTP ${voicesRes.status}: ${parsed.detailMessage}`;
      }

      return res.status(200).json({
        secretConfigured: true,
        connected: voicesRes.ok,
        httpStatus: voicesRes.ok ? voicesRes.status : voicesRes.status || subRes.status,
        runtime,
        vercelEnv,
        providerError,
        subscription,
        voicesSummary,
        checkedAt,
      });
    } catch (err) {
      return res.status(200).json({
        secretConfigured: true,
        connected: false,
        httpStatus: 503,
        runtime,
        vercelEnv,
        providerError:
          err instanceof Error
            ? `Upstream connection error to api.elevenlabs.io: ${err.message}`
            : 'Upstream connection error to api.elevenlabs.io.',
        subscription: null,
        voicesSummary: null,
        checkedAt,
      });
    }
  });

  // 3. Gemini TTS Chunk Generation
  app.post('/api/tts/generate-chunk', async (req, res) => {
    try {
      const client = getTtsClient();
      if (!client) {
        return res.status(503).json({
          code: 'MISSING_API_KEY',
          error:
            'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in AI Studio Settings > Secrets or Vercel Environment Variables.',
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

  // 4. Gemini Voice Preview (real TTS call)
  app.post('/api/tts/preview', async (req, res) => {
    try {
      const client = getTtsClient();
      if (!client) {
        return res.status(503).json({
          code: 'MISSING_API_KEY',
          error:
            'GEMINI_API_KEY is not configured. Add it in Settings > Secrets or Vercel Environment Variables to preview voices.',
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

  // 5. Custom Voice Listing (Official ElevenLabs GET /v1/voices)
  app.get('/api/custom-voices', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const apiKey = getElevenLabsKey();
    if (!apiKey) {
      return res.json({
        configured: false,
        voices: [],
      });
    }

    try {
      const upstream = await fetch(`${ELEVENLABS_API_BASE}/voices`, {
        headers: {
          'xi-api-key': apiKey,
          Accept: 'application/json',
        },
      });

      const bodyText = await upstream.text();
      if (!upstream.ok) {
        const classified = classifyElevenLabsHttpError(
          upstream.status,
          bodyText,
          'Loading saved custom voices',
        );
        return res.status(classified.httpStatus).json({
          configured: true,
          code: classified.code,
          error: classified.error,
          retryable: classified.retryable,
        });
      }

      const data = JSON.parse(bodyText) as {
        voices?: Array<{
          voice_id: string;
          name: string;
          category?: string;
          description?: string;
          preview_url?: string;
        }>;
      };

      // Include all non-premade account voices (cloned, generated, professional)
      const customVoices = (data.voices ?? [])
        .filter((v) => v.category && v.category !== 'premade')
        .map((v) => ({
          voiceId: v.voice_id,
          name: v.name,
          description: v.description || 'Personal custom voice',
          previewUrl: v.preview_url || '',
          category: v.category || 'cloned',
          isEditable: v.category === 'cloned' || v.category === 'generated',
        }));

      return res.json({
        configured: true,
        voices: customVoices,
      });
    } catch (err) {
      return res.status(503).json({
        configured: true,
        code: 'UPSTREAM_NETWORK_ERROR',
        error:
          err instanceof Error
            ? `Backend could not reach ElevenLabs API: ${err.message}`
            : 'Backend could not reach ElevenLabs API.',
        retryable: true,
      });
    }
  });

  // 6. Create Real Reusable Voice Clone (Official ElevenLabs POST /v1/voices/add)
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
            'Custom Voice Cloning requires ELEVENLABS_API_KEY configured on the server (AI Studio Settings > Secrets or Vercel Environment Variables).',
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
          const safeFileName = (file.originalname || 'voice-sample.mp3').replace(
            /[^a-zA-Z0-9._-]/g,
            '_',
          );
          const blob = new Blob([new Uint8Array(file.buffer)], {
            type: file.mimetype || 'audio/mpeg',
          });
          formData.append('files', blob, safeFileName);
        }

        const upstream = await fetch(`${ELEVENLABS_API_BASE}/voices/add`, {
          method: 'POST',
          headers: {
            'xi-api-key': apiKey,
          },
          body: formData,
        });

        const responseText = await upstream.text();
        if (!upstream.ok) {
          const classified = classifyElevenLabsHttpError(
            upstream.status,
            responseText,
            'Creating voice clone',
          );
          return res.status(classified.httpStatus).json({
            code: classified.code,
            error: classified.error,
            retryable: classified.retryable,
          });
        }

        const created = JSON.parse(responseText) as {
          voice_id: string;
          requires_verification?: boolean;
        };

        return res.json({
          voice: {
            voiceId: created.voice_id,
            name,
            description,
            category: 'cloned',
            isEditable: true,
          },
          requiresVerification: Boolean(created.requires_verification),
        });
      } catch (err) {
        return res.status(503).json({
          code: 'UPSTREAM_NETWORK_ERROR',
          error:
            err instanceof Error
              ? `Network error while contacting ElevenLabs voice cloning API: ${err.message}`
              : 'Network error while creating custom voice.',
          retryable: true,
        });
      }
    });
  });

  // 7. Rename Custom Voice (Official ElevenLabs POST /v1/voices/:voiceId/edit)
  app.patch('/api/custom-voices/:voiceId', async (req, res) => {
    const apiKey = getElevenLabsKey();
    if (!apiKey) {
      return res.status(503).json({
        code: 'MISSING_ELEVENLABS_KEY',
        error: 'ELEVENLABS_API_KEY is not configured on the server.',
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
        `${ELEVENLABS_API_BASE}/voices/${encodeURIComponent(voiceId)}/edit`,
        {
          method: 'POST',
          headers: {
            'xi-api-key': apiKey,
          },
          body: formData,
        },
      );

      const bodyText = await upstream.text();
      if (!upstream.ok) {
        const classified = classifyElevenLabsHttpError(
          upstream.status,
          bodyText,
          'Renaming voice',
        );
        return res.status(classified.httpStatus).json({
          code: classified.code,
          error: classified.error,
          retryable: classified.retryable,
        });
      }

      return res.json({ success: true, voiceId, name });
    } catch (err) {
      return res.status(503).json({
        code: 'UPSTREAM_NETWORK_ERROR',
        error:
          err instanceof Error ? err.message : 'Network error while renaming voice.',
        retryable: true,
      });
    }
  });

  // 8. Delete Custom Voice (Official ElevenLabs DELETE /v1/voices/:voiceId)
  app.delete('/api/custom-voices/:voiceId', async (req, res) => {
    const apiKey = getElevenLabsKey();
    if (!apiKey) {
      return res.status(503).json({
        code: 'MISSING_ELEVENLABS_KEY',
        error: 'ELEVENLABS_API_KEY is not configured on the server.',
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
        `${ELEVENLABS_API_BASE}/voices/${encodeURIComponent(voiceId)}`,
        {
          method: 'DELETE',
          headers: {
            'xi-api-key': apiKey,
          },
        },
      );

      const bodyText = await upstream.text();
      if (!upstream.ok) {
        const classified = classifyElevenLabsHttpError(
          upstream.status,
          bodyText,
          'Deleting voice',
        );
        return res.status(classified.httpStatus).json({
          code: classified.code,
          error: classified.error,
          retryable: classified.retryable,
        });
      }

      return res.json({ success: true, voiceId });
    } catch (err) {
      return res.status(503).json({
        code: 'UPSTREAM_NETWORK_ERROR',
        error:
          err instanceof Error ? err.message : 'Network error while deleting voice.',
        retryable: true,
      });
    }
  });

  // 9. Custom Voice Speech Generation (Official ElevenLabs POST /v1/text-to-speech/:voiceId)
  app.post('/api/custom-voices/generate-chunk', async (req, res) => {
    const apiKey = getElevenLabsKey();
    if (!apiKey) {
      return res.status(503).json({
        code: 'MISSING_ELEVENLABS_KEY',
        error:
          'ELEVENLABS_API_KEY is not configured on the server. Add it in AI Studio Settings > Secrets or Vercel Environment Variables.',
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

    const stability = clamp(body.stability, 0, 1, 0.55);
    const similarityBoost = clamp(body.similarityBoost, 0, 1, 0.78);
    const style = clamp(body.style, 0, 1, 0.2);
    const speed = clamp(body.speed, 0.7, 1.2, 1.0);

    try {
      const upstream = await fetch(
        `${ELEVENLABS_API_BASE}/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`,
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
        const classified = classifyElevenLabsHttpError(
          upstream.status,
          errText,
          'Custom voice generation',
        );
        return res.status(classified.httpStatus).json({
          code: classified.code,
          error: classified.error,
          retryable: classified.retryable,
        });
      }

      const arrayBuffer = await upstream.arrayBuffer();
      if (arrayBuffer.byteLength === 0) {
        return res.status(502).json({
          code: 'EMPTY_AUDIO',
          error: 'ElevenLabs returned an empty audio response. Please retry.',
          retryable: true,
        });
      }

      const base64Audio = Buffer.from(arrayBuffer).toString('base64');

      return res.json({
        audioBase64: base64Audio,
        mimeType: 'audio/mpeg',
        voiceId,
        detectedLanguage: detectLanguageFromText(text),
      });
    } catch (err) {
      return res.status(503).json({
        code: 'UPSTREAM_NETWORK_ERROR',
        error:
          err instanceof Error
            ? `Network error during custom voice generation: ${err.message}`
            : 'Network error during custom voice generation.',
        retryable: true,
      });
    }
  });

  // Ensure unknown /api/* paths always return structured JSON (never HTML)
  app.use('/api', (_req, res) => {
    res.status(404).json({
      code: 'API_ROUTE_NOT_FOUND',
      error: 'API route not found.',
      retryable: false,
    });
  });

  // Global JSON error handler for malformed payloads or unexpected exceptions
  app.use(
    (
      err: unknown,
      req: express.Request,
      res: express.Response,
      next: express.NextFunction,
    ) => {
      if (req.path.startsWith('/api')) {
        const message =
          err instanceof Error ? err.message : 'Unexpected server error.';
        return res.status(500).json({
          code: 'SERVER_ERROR',
          error: message,
          retryable: true,
        });
      }
      return next(err);
    },
  );

  return app;
}
