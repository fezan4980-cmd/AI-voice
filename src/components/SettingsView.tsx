import { useState } from 'react';
import { CheckCircle2, Database, KeyRound, ShieldCheck, Trash2, AlertCircle } from 'lucide-react';
import {
  GEMINI_TTS_MODELS,
  LANGUAGE_OPTIONS,
  type GeminiTtsModel,
  type SupportedLanguage,
} from '../shared/studioConfig';

export interface StudioPreferences {
  defaultLanguage: SupportedLanguage;
  defaultGeminiModel: GeminiTtsModel;
  useNastaliqForUrdu: boolean;
  chunkTargetChars: number;
}

interface SettingsViewProps {
  preferences: StudioPreferences;
  onUpdatePreferences: (next: StudioPreferences) => void;
  geminiConfigured: boolean;
  elevenLabsConfigured: boolean;
  recordingsCount: number;
  samplesCount: number;
  totalBytes: number;
  onClearAllHistory: () => Promise<void>;
  onClearAllSamples: () => Promise<void>;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function SettingsView({
  preferences,
  onUpdatePreferences,
  geminiConfigured,
  elevenLabsConfigured,
  recordingsCount,
  samplesCount,
  totalBytes,
  onClearAllHistory,
  onClearAllSamples,
}: SettingsViewProps) {
  const [confirmClearHistory, setConfirmClearHistory] = useState(false);
  const [confirmClearSamples, setConfirmClearSamples] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const handleClearHistory = async () => {
    await onClearAllHistory();
    setConfirmClearHistory(false);
    setStatusMessage('All locally stored generated audio files have been cleared.');
  };

  const handleClearSamples = async () => {
    await onClearAllSamples();
    setConfirmClearSamples(false);
    setStatusMessage('All locally saved voice sample drafts have been deleted.');
  };

  return (
    <div className="space-y-8 max-w-4xl pb-8">
      <div>
        <h1 className="font-display-studio text-3xl sm:text-4xl font-semibold text-[#F4F1EA]">
          Studio Settings
        </h1>
        <p className="mt-1 text-sm text-[#9BA8BF]">
          Configure default language behavior, long-text chunking, local storage, and review
          server-side API configuration.
        </p>
      </div>

      {statusMessage && (
        <div className="rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-4 py-3 text-sm text-[#F4F1EA] flex items-center justify-between gap-4">
          <span>{statusMessage}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-xs text-[#D4AF37] hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Generation Preferences */}
      <section className="rounded-xl border border-[#1E2B45] bg-[#0D1526] p-6 space-y-6">
        <h2 className="text-base font-semibold text-[#F4F1EA]">Editor & Generation Defaults</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="space-y-2">
            <label htmlFor="pref-default-lang" className="block text-xs font-medium text-[#9BA8BF]">
              Default Language Mode
            </label>
            <select
              id="pref-default-lang"
              value={preferences.defaultLanguage}
              onChange={(e) =>
                onUpdatePreferences({
                  ...preferences,
                  defaultLanguage: e.target.value as SupportedLanguage,
                })
              }
              className="w-full min-h-[44px] rounded-xl border border-[#1E2B45] bg-[#070B14] px-3.5 text-sm text-[#F4F1EA]"
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label} ({opt.nativeLabel})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <label htmlFor="pref-default-model" className="block text-xs font-medium text-[#9BA8BF]">
              Default Gemini TTS Model
            </label>
            <select
              id="pref-default-model"
              value={preferences.defaultGeminiModel}
              onChange={(e) =>
                onUpdatePreferences({
                  ...preferences,
                  defaultGeminiModel: e.target.value as GeminiTtsModel,
                })
              }
              className="w-full min-h-[44px] rounded-xl border border-[#1E2B45] bg-[#070B14] px-3.5 text-sm text-[#F4F1EA]"
            >
              {GEMINI_TTS_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-2 pt-2 border-t border-[#1A253D]">
          <div className="flex items-center justify-between">
            <label htmlFor="pref-chunk-size" className="text-xs font-medium text-[#9BA8BF]">
              Long-Text Auto-Chunk Target Size
            </label>
            <span className="text-xs font-mono text-[#D4AF37] tabular-nums">
              {preferences.chunkTargetChars} characters / section
            </span>
          </div>
          <input
            id="pref-chunk-size"
            type="range"
            min={500}
            max={1600}
            step={100}
            value={preferences.chunkTargetChars}
            onChange={(e) =>
              onUpdatePreferences({
                ...preferences,
                chunkTargetChars: Number(e.target.value),
              })
            }
            className="studio-slider w-full"
          />
          <p className="text-xs text-[#7E8DA8]">
            Smaller chunks (700–1000 chars) improve narration consistency and pacing across long
            Urdu documentaries while preserving paragraph breaks and exact wording.
          </p>
        </div>

        <div className="flex items-center justify-between gap-4 pt-2 border-t border-[#1A253D]">
          <div>
            <p className="text-sm font-medium text-[#F4F1EA]">Urdu Nastaliq Script Rendering</p>
            <p className="text-xs text-[#8D9BB5] mt-0.5">
              Render Urdu scripts in authentic Noto Nastaliq Urdu right-to-left typography.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={preferences.useNastaliqForUrdu}
            onClick={() =>
              onUpdatePreferences({
                ...preferences,
                useNastaliqForUrdu: !preferences.useNastaliqForUrdu,
              })
            }
            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
              preferences.useNastaliqForUrdu ? 'bg-[#D4AF37]' : 'bg-[#1E2B45]'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-[#070B14] transition-transform ${
                preferences.useNastaliqForUrdu ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </section>

      {/* Server-Side API Configuration Status (Read-Only — No Key Inputs) */}
      <section className="rounded-xl border border-[#1E2B45] bg-[#0D1526] p-6 space-y-5">
        <div className="flex items-center gap-2.5">
          <KeyRound className="w-5 h-5 text-[#D4AF37]" />
          <h2 className="text-base font-semibold text-[#F4F1EA]">
            Server-Side API Credentials
          </h2>
        </div>

        <p className="text-xs text-[#9BA8BF] leading-relaxed">
          For personal security, API keys are never stored in browser JavaScript or entered inside
          app forms. Configure secrets strictly in your AI Studio environment under{' '}
          <span className="text-[#F4F1EA] font-medium">Settings &gt; Secrets</span>.
        </p>

        <div className="divide-y divide-[#1A253D]">
          <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-[#F4F1EA]">
                Google Gemini Text-to-Speech (<span className="font-mono text-xs">GEMINI_API_KEY</span>)
              </p>
              <p className="text-xs text-[#8D9BB5] mt-0.5">
                Powers standard voiceover generation using Gemini 3.8 Flash Lite TTS &amp; Flash TTS.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs font-medium shrink-0">
              {geminiConfigured ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span className="text-emerald-300">Configured on server</span>
                </>
              ) : (
                <>
                  <AlertCircle className="w-4 h-4 text-amber-400" />
                  <span className="text-amber-300">Not detected</span>
                </>
              )}
            </div>
          </div>

          <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-[#F4F1EA]">
                ElevenLabs Voice Cloning (<span className="font-mono text-xs">ELEVENLABS_API_KEY</span>)
              </p>
              <p className="text-xs text-[#8D9BB5] mt-0.5">
                Optional external provider required only for creating &amp; speaking with personal
                cloned voices (Starter plan or higher).
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs font-medium shrink-0">
              {elevenLabsConfigured ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span className="text-emerald-300">Configured on server</span>
                </>
              ) : (
                <>
                  <AlertCircle className="w-4 h-4 text-[#9BA8BF]" />
                  <span className="text-[#9BA8BF]">Not configured (optional)</span>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Local Privacy & IndexedDB Storage */}
      <section className="rounded-xl border border-[#1E2B45] bg-[#0D1526] p-6 space-y-5">
        <div className="flex items-center gap-2.5">
          <Database className="w-5 h-5 text-[#D4AF37]" />
          <h2 className="text-base font-semibold text-[#F4F1EA]">Local Browser Storage &amp; Privacy</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-2">
          <div>
            <p className="text-xs text-[#9BA8BF]">Generated Audio Files</p>
            <p className="text-lg font-semibold text-[#F4F1EA] tabular-nums mt-1">
              {recordingsCount}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#9BA8BF]">Saved Voice Sample Drafts</p>
            <p className="text-lg font-semibold text-[#F4F1EA] tabular-nums mt-1">
              {samplesCount}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#9BA8BF]">Total Local Storage</p>
            <p className="text-lg font-semibold text-[#F4F1EA] tabular-nums mt-1">
              {formatBytes(totalBytes)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#1A253D]">
          {!confirmClearHistory ? (
            <button
              type="button"
              disabled={recordingsCount === 0}
              onClick={() => setConfirmClearHistory(true)}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-lg border border-red-900/60 text-red-300 text-xs font-medium hover:bg-red-950/50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Audio History</span>
            </button>
          ) : (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-red-300">Delete all {recordingsCount} audio files?</span>
              <button
                type="button"
                onClick={handleClearHistory}
                className="min-h-[38px] px-3 py-1.5 rounded-lg bg-red-600 text-white font-medium hover:bg-red-500 cursor-pointer"
              >
                Confirm Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmClearHistory(false)}
                className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#1E2B45] text-[#CBD5E1] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}

          {!confirmClearSamples ? (
            <button
              type="button"
              disabled={samplesCount === 0}
              onClick={() => setConfirmClearSamples(true)}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-lg border border-[#1E2B45] text-[#CBD5E1] text-xs font-medium hover:border-red-900/60 hover:text-red-300 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Local Voice Samples</span>
            </button>
          ) : (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-red-300">Delete {samplesCount} sample drafts?</span>
              <button
                type="button"
                onClick={handleClearSamples}
                className="min-h-[38px] px-3 py-1.5 rounded-lg bg-red-600 text-white font-medium hover:bg-red-500 cursor-pointer"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmClearSamples(false)}
                className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#1E2B45] text-[#CBD5E1] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>

        <div className="flex items-start gap-2.5 pt-3 border-t border-[#1A253D] text-xs text-[#8D9BB5]">
          <ShieldCheck className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            Built strictly for personal use: no user accounts, no login walls, no subscriptions, no
            advertising, and no third-party analytics. All generated voiceovers stay inside your
            local browser storage until you download or delete them.
          </p>
        </div>
      </section>
    </div>
  );
}
