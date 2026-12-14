import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ClipboardPaste,
  Loader2,
  Mic,
  RefreshCw,
  SlidersHorizontal,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import {
  CUSTOM_INSTRUCTION_PRESETS,
  GEMINI_PREBUILT_VOICES,
  LANGUAGE_OPTIONS,
  NARRATION_TEMPLATES,
  SPEAKING_PACES,
  SPEAKING_STYLES,
  detectLanguageFromText,
  type CustomClonedVoice,
  type GeminiTtsModel,
  type GeminiVoiceName,
  type GenerationMode,
  type ResolvedLanguage,
  type SpeakingPaceId,
  type SpeakingStyleId,
  type SupportedLanguage,
} from '../shared/studioConfig';
import { countWords, estimateSpeechSeconds, splitTextIntoChunks } from '../lib/textChunker';
import { formatAudioTime } from '../lib/audioEncoder';
import type { StoredRecording } from '../lib/audioDb';
import { StudioAudioPlayer } from './StudioAudioPlayer';

export interface GenerationProgress {
  phase: 'generating' | 'encoding';
  currentChunk: number;
  totalChunks: number;
}

export interface StudioErrorState {
  message: string;
  code?: string;
  retryable?: boolean;
}

interface TextToSpeechStudioProps {
  text: string;
  mode: GenerationMode;
  language: SupportedLanguage;
  geminiModel: GeminiTtsModel;
  geminiVoice: GeminiVoiceName;
  speakingStyle: SpeakingStyleId;
  speakingPace: SpeakingPaceId;
  customInstruction: string;
  customVoices: CustomClonedVoice[];
  selectedCustomVoiceId: string;
  useNastaliqForUrdu: boolean;
  chunkTargetChars: number;
  geminiConfigured: boolean;
  elevenLabsConfigured: boolean;
  isGenerating: boolean;
  progress: GenerationProgress | null;
  error: StudioErrorState | null;
  activeRecording: StoredRecording | null;
  onChangeText: (val: string) => void;
  onChangeMode: (mode: GenerationMode) => void;
  onChangeLanguage: (lang: SupportedLanguage) => void;
  onChangeGeminiVoice: (voice: GeminiVoiceName) => void;
  onChangeCustomVoiceId: (id: string) => void;
  onChangeStyle: (style: SpeakingStyleId) => void;
  onChangePace: (pace: SpeakingPaceId) => void;
  onChangeCustomInstruction: (instruction: string) => void;
  onGenerate: () => void;
  onCancelGeneration: () => void;
  onDismissError: () => void;
  onOpenVoiceSettings: () => void;
  onOpenCustomVoices: () => void;
  onOpenFullPlayer: () => void;
}

const LANGUAGE_LABELS: Record<ResolvedLanguage, string> = {
  ur: 'Urdu (اردو)',
  hi: 'Hindi (हिन्दी)',
  en: 'English',
  ar: 'Arabic (العربية)',
};

export function TextToSpeechStudio({
  text,
  mode,
  language,
  geminiModel,
  geminiVoice,
  speakingStyle,
  speakingPace,
  customInstruction,
  customVoices,
  selectedCustomVoiceId,
  useNastaliqForUrdu,
  chunkTargetChars,
  geminiConfigured,
  elevenLabsConfigured,
  isGenerating,
  progress,
  error,
  activeRecording,
  onChangeText,
  onChangeMode,
  onChangeLanguage,
  onChangeGeminiVoice,
  onChangeCustomVoiceId,
  onChangeStyle,
  onChangePace,
  onChangeCustomInstruction,
  onGenerate,
  onCancelGeneration,
  onDismissError,
  onOpenVoiceSettings,
  onOpenCustomVoices,
  onOpenFullPlayer,
}: TextToSpeechStudioProps) {
  const [pasteError, setPasteError] = useState<string | null>(null);
  const [showChunkPreview, setShowChunkPreview] = useState(false);

  const detectedLang = useMemo(() => detectLanguageFromText(text), [text]);
  const effectiveLang: ResolvedLanguage = language === 'auto' ? detectedLang : language;
  const isRtl = effectiveLang === 'ur' || effectiveLang === 'ar';

  const charCount = text.length;
  const wordCount = useMemo(() => countWords(text), [text]);
  const estSeconds = useMemo(() => estimateSpeechSeconds(text), [text]);
  const chunks = useMemo(
    () => splitTextIntoChunks(text, chunkTargetChars),
    [text, chunkTargetChars],
  );

  const handlePaste = async () => {
    setPasteError(null);
    try {
      const clip = await navigator.clipboard.readText();
      if (clip) {
        onChangeText(text ? `${text}\n\n${clip}` : clip);
      } else {
        setPasteError('Clipboard is empty.');
      }
    } catch {
      setPasteError('Browser blocked clipboard access. Paste directly into the editor with Ctrl+V / long-press.');
    }
  };

  const progressPercent = progress
    ? progress.phase === 'encoding'
      ? 96
      : Math.max(8, Math.round(((progress.currentChunk - 0.5) / progress.totalChunks) * 90))
    : 0;

  return (
    <div className="space-y-6 pb-8">
      {/* Studio Header & Mode Switch */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="font-display-studio text-3xl sm:text-4xl font-semibold text-[#F4F1EA]">
            Text to Speech Studio
          </h1>
          <p className="mt-1 text-sm text-[#9BA8BF]">
            Write or paste your script, refine vocal delivery, and export clean MP3 narration.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0D1526] border border-[#1E2B45] self-start">
          <button
            type="button"
            disabled={isGenerating}
            onClick={() => onChangeMode('gemini')}
            className={`inline-flex items-center gap-2 min-h-[42px] px-4 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'gemini'
                ? 'bg-[#D4AF37] text-[#070B14]'
                : 'text-[#9BA8BF] hover:text-[#F4F1EA]'
            }`}
          >
            <Volume2 className="w-4 h-4" />
            <span>Gemini TTS</span>
          </button>
          <button
            type="button"
            disabled={isGenerating}
            onClick={() => onChangeMode('custom')}
            className={`inline-flex items-center gap-2 min-h-[42px] px-4 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'custom'
                ? 'bg-[#D4AF37] text-[#070B14]'
                : 'text-[#9BA8BF] hover:text-[#F4F1EA]'
            }`}
          >
            <Mic className="w-4 h-4" />
            <span>Custom Voice</span>
          </button>
        </div>
      </div>

      {/* Main Workspace Grid: Editor (Left 7/12) + Voice Direction Controls (Right 5/12) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Script Editor */}
        <div className="xl:col-span-7 space-y-4">
          <div className="rounded-2xl border border-[#1E2B45] bg-[#0D1526] overflow-hidden">
            {/* Editor Toolbar */}
            <div className="px-4 sm:px-5 py-3.5 border-b border-[#1A253D] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 flex-wrap">
                <label htmlFor="tts-language" className="sr-only">
                  Script Language
                </label>
                <select
                  id="tts-language"
                  value={language}
                  disabled={isGenerating}
                  onChange={(e) => onChangeLanguage(e.target.value as SupportedLanguage)}
                  className="min-h-[38px] rounded-lg border border-[#1E2B45] bg-[#070B14] px-3 text-xs font-medium text-[#F4F1EA]"
                >
                  {LANGUAGE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.id === 'auto'
                        ? `Auto-Detect (${LANGUAGE_LABELS[detectedLang]})`
                        : `${opt.label} (${opt.nativeLabel})`}
                    </option>
                  ))}
                </select>

                <span className="text-xs text-[#8D9BB5]">
                  {isRtl ? 'RTL Script' : 'LTR Script'}
                  {effectiveLang === 'ur' && useNastaliqForUrdu ? ' · Nastaliq' : ''}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={isGenerating}
                  onClick={handlePaste}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg border border-[#1E2B45] bg-[#070B14] text-xs font-medium text-[#CBD5E1] hover:border-[#D4AF37]/60 hover:text-[#E5C458] transition-colors cursor-pointer"
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  <span>Paste</span>
                </button>
                <button
                  type="button"
                  disabled={isGenerating || !text}
                  onClick={() => onChangeText('')}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg border border-[#1E2B45] bg-[#070B14] text-xs font-medium text-[#CBD5E1] hover:border-red-900/60 hover:text-red-300 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear</span>
                </button>
              </div>
            </div>

            {pasteError && (
              <div className="px-5 py-2.5 bg-amber-950/30 border-b border-amber-900/40 text-xs text-amber-200 flex items-center justify-between gap-2">
                <span>{pasteError}</span>
                <button
                  type="button"
                  onClick={() => setPasteError(null)}
                  className="text-amber-300 hover:underline cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}

            {/* Textarea */}
            <textarea
              aria-label="Narration script text"
              dir={isRtl ? 'rtl' : 'ltr'}
              rows={11}
              disabled={isGenerating}
              value={text}
              onChange={(e) => onChangeText(e.target.value)}
              placeholder={
                effectiveLang === 'ur'
                  ? 'یہاں اپنا اردو، ہندی، انگریزی یا عربی اسکرپٹ لکھیں یا پیسٹ کریں...'
                  : 'Write or paste your Urdu, Hindi, English, or Arabic script here. Paragraph breaks are preserved automatically...'
              }
              className={`w-full bg-[#080D18] px-5 py-4 text-[#F4F1EA] placeholder:text-[#5B6B87] resize-y focus:outline-none min-h-[260px] ${
                effectiveLang === 'ur' && useNastaliqForUrdu
                  ? 'font-urdu-nastaliq text-xl'
                  : effectiveLang === 'ar'
                    ? 'font-arabic-naskh text-xl'
                    : effectiveLang === 'hi'
                      ? 'font-hindi-devanagari text-base'
                      : 'text-base leading-relaxed'
              }`}
            />

            {/* Editor Footer Counters & Long-Text Chunking Summary */}
            <div className="px-4 sm:px-5 py-3 border-t border-[#1A253D] bg-[#0B1120] flex flex-wrap items-center justify-between gap-3 text-xs text-[#9BA8BF]">
              <div className="flex items-center gap-3 font-mono tabular-nums flex-wrap">
                <span>{charCount.toLocaleString()} chars</span>
                <span aria-hidden="true">·</span>
                <span>{wordCount.toLocaleString()} words</span>
                <span aria-hidden="true">·</span>
                <span>~{formatAudioTime(estSeconds)} est.</span>
              </div>

              <div className="flex items-center gap-3">
                {chunks.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setShowChunkPreview((s) => !s)}
                    className="text-[#D4AF37] hover:text-[#E5C458] font-medium cursor-pointer"
                  >
                    {chunks.length} auto-sections ({showChunkPreview ? 'Hide' : 'Preview'})
                  </button>
                )}
                {chunks.length === 1 && (
                  <span className="text-[#7E8DA8]">1 section · exact wording preserved</span>
                )}
              </div>
            </div>

            {showChunkPreview && chunks.length > 1 && (
              <div className="px-5 py-4 border-t border-[#1A253D] bg-[#070B14] space-y-2.5 max-h-56 overflow-y-auto">
                <p className="text-xs text-[#9BA8BF]">
                  Long text will be generated in {chunks.length} ordered sections and combined into
                  one seamless MP3 without altering your text:
                </p>
                {chunks.map((chunk) => (
                  <div
                    key={chunk.index}
                    className="rounded-lg border border-[#1A253D] bg-[#0D1526] p-3 text-xs"
                  >
                    <div className="flex items-center justify-between text-[#D4AF37] mb-1 font-mono tabular-nums">
                      <span>Section {chunk.index + 1}</span>
                      <span>{chunk.text.length} chars</span>
                    </div>
                    <p
                      dir={isRtl ? 'rtl' : 'ltr'}
                      className="text-[#CBD5E1] line-clamp-2 whitespace-pre-wrap"
                    >
                      {chunk.text}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Quick Sample Loaders when editor is empty */}
          {!text.trim() && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-[#8D9BB5]">Quick sample scripts:</span>
              {NARRATION_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    onChangeText(tpl.sampleText);
                    onChangeLanguage(tpl.language);
                    onChangeStyle(tpl.style);
                    onChangePace(tpl.pace);
                    onChangeCustomInstruction(tpl.customInstruction);
                  }}
                  className="min-h-[34px] px-3 rounded-lg border border-[#1E2B45] bg-[#0D1526] text-[#CBD5E1] hover:border-[#D4AF37]/60 hover:text-[#E5C458] transition-colors cursor-pointer"
                >
                  {tpl.title}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Voice & Style Controls + Generate CTA */}
        <div className="xl:col-span-5 space-y-4">
          <div className="rounded-2xl border border-[#1E2B45] bg-[#0D1526] p-5 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#F4F1EA]">
                {mode === 'gemini' ? 'Gemini Voice & Delivery' : 'Custom Cloned Voice'}
              </h2>
              <button
                type="button"
                onClick={onOpenVoiceSettings}
                className="inline-flex items-center gap-1 text-xs text-[#D4AF37] hover:text-[#E5C458] cursor-pointer whitespace-nowrap"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>All settings</span>
              </button>
            </div>

            {mode === 'gemini' ? (
              <>
                <div className="space-y-2">
                  <label htmlFor="studio-voice" className="block text-xs font-medium text-[#9BA8BF]">
                    Voice ({geminiModel === 'gemini-3.8-flash-tts' ? 'Flash TTS' : 'Flash Lite TTS'})
                  </label>
                  <select
                    id="studio-voice"
                    disabled={isGenerating}
                    value={geminiVoice}
                    onChange={(e) => onChangeGeminiVoice(e.target.value as GeminiVoiceName)}
                    className="w-full min-h-[44px] rounded-xl border border-[#1E2B45] bg-[#070B14] px-3.5 text-sm text-[#F4F1EA]"
                  >
                    {GEMINI_PREBUILT_VOICES.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} — {v.category}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label htmlFor="studio-style" className="block text-xs font-medium text-[#9BA8BF]">
                      Speaking Style
                    </label>
                    <select
                      id="studio-style"
                      disabled={isGenerating}
                      value={speakingStyle}
                      onChange={(e) => onChangeStyle(e.target.value as SpeakingStyleId)}
                      className="w-full min-h-[44px] rounded-xl border border-[#1E2B45] bg-[#070B14] px-3 text-sm text-[#F4F1EA]"
                    >
                      {SPEAKING_STYLES.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="studio-pace" className="block text-xs font-medium text-[#9BA8BF]">
                      Speaking Speed
                    </label>
                    <select
                      id="studio-pace"
                      disabled={isGenerating}
                      value={speakingPace}
                      onChange={(e) => onChangePace(e.target.value as SpeakingPaceId)}
                      className="w-full min-h-[44px] rounded-xl border border-[#1E2B45] bg-[#070B14] px-3 text-sm text-[#F4F1EA]"
                    >
                      {SPEAKING_PACES.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label} ({p.rateLabel})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="studio-custom-instruction"
                      className="text-xs font-medium text-[#9BA8BF]"
                    >
                      Custom Voice Instruction
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeCustomInstruction(CUSTOM_INSTRUCTION_PRESETS[0].instruction)
                      }
                      className="text-[11px] text-[#D4AF37] hover:underline cursor-pointer"
                    >
                      Islamic Doc Preset
                    </button>
                  </div>
                  <textarea
                    id="studio-custom-instruction"
                    rows={3}
                    maxLength={600}
                    disabled={isGenerating}
                    value={customInstruction}
                    onChange={(e) => onChangeCustomInstruction(e.target.value)}
                    placeholder="e.g., Speak in a deep, mature male voice with respectful pauses and clear Urdu pronunciation."
                    className="w-full rounded-xl border border-[#1E2B45] bg-[#070B14] p-3 text-xs text-[#F4F1EA] placeholder:text-[#5B6B87] leading-relaxed"
                  />
                </div>
              </>
            ) : (
              /* Custom Cloned Voice Mode */
              <div className="space-y-4">
                {customVoices.length > 0 ? (
                  <div className="space-y-2">
                    <label htmlFor="studio-custom-voice" className="block text-xs font-medium text-[#9BA8BF]">
                      Select Your Cloned Voice
                    </label>
                    <select
                      id="studio-custom-voice"
                      disabled={isGenerating}
                      value={selectedCustomVoiceId}
                      onChange={(e) => onChangeCustomVoiceId(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-[#1E2B45] bg-[#070B14] px-3.5 text-sm text-[#F4F1EA]"
                    >
                      {customVoices.map((cv) => (
                        <option key={cv.voiceId} value={cv.voiceId}>
                          {cv.name}
                        </option>
                      ))}
                    </select>
                    <p className="text-xs text-[#7E8DA8]">
                      Powered by ElevenLabs Multilingual v2 with your fine-tuned stability and
                      speed settings.
                    </p>
                  </div>
                ) : (
                  <div className="rounded-xl border border-[#1E2B45] bg-[#070B14] p-4 space-y-3">
                    <p className="text-xs font-medium text-[#F4F1EA]">
                      {elevenLabsConfigured
                        ? 'No custom cloned voices created yet'
                        : 'Personal Voice Cloning requires ElevenLabs setup'}
                    </p>
                    <p className="text-xs text-[#8D9BB5] leading-relaxed">
                      {elevenLabsConfigured
                        ? 'Record or upload your voice in My Custom Voices to create your reusable personal voice.'
                        : 'Add ELEVENLABS_API_KEY in AI Studio Settings > Secrets, then record or upload your voice sample in My Custom Voices.'}
                    </p>
                    <button
                      type="button"
                      onClick={onOpenCustomVoices}
                      className="min-h-[40px] px-3.5 rounded-lg bg-[#162138] text-[#E5C458] text-xs font-semibold hover:bg-[#D4AF37] hover:text-[#070B14] transition-colors cursor-pointer"
                    >
                      Open My Custom Voices
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Missing Key Notice */}
            {mode === 'gemini' && !geminiConfigured && (
              <div className="rounded-xl border border-amber-800/60 bg-amber-950/30 p-3.5 text-xs text-amber-200 leading-relaxed">
                <strong className="text-amber-100">GEMINI_API_KEY not detected:</strong> Configure
                your Gemini API key in AI Studio <span className="font-semibold">Settings &gt; Secrets</span>{' '}
                to enable live voice synthesis.
              </div>
            )}

            {/* Error Banner with Retry */}
            {error && (
              <div className="rounded-xl border border-red-900/70 bg-red-950/40 p-4 space-y-3">
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-red-200">
                      Voice Generation Error{error.code ? ` · ${error.code}` : ''}
                    </p>
                    <p className="mt-1 text-xs text-red-200/90 leading-relaxed">{error.message}</p>
                  </div>
                  <button
                    type="button"
                    aria-label="Dismiss error"
                    onClick={onDismissError}
                    className="text-red-300 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {error.retryable !== false && (
                  <button
                    type="button"
                    onClick={onGenerate}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-lg bg-red-900/60 text-red-100 text-xs font-semibold hover:bg-red-800/80 transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Retry Generation</span>
                  </button>
                )}
              </div>
            )}

            {/* Generation Progress Indicator */}
            {isGenerating && progress && (
              <div className="rounded-xl border border-[#D4AF37]/40 bg-[#0A101F] p-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#E5C458] font-medium flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    {progress.phase === 'encoding'
                      ? 'Combining sections & encoding MP3...'
                      : `Generating section ${progress.currentChunk} of ${progress.totalChunks}...`}
                  </span>
                  <span className="font-mono text-[#9BA8BF] tabular-nums">{progressPercent}%</span>
                </div>
                <div className="h-2 rounded-full bg-[#162138] overflow-hidden">
                  <div
                    style={{ width: `${progressPercent}%` }}
                    className="h-full bg-[#D4AF37] transition-all duration-300"
                  />
                </div>
              </div>
            )}

            {/* Primary Generate / Cancel CTA */}
            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={
                  isGenerating ||
                  !text.trim() ||
                  (mode === 'custom' && (!elevenLabsConfigured || !selectedCustomVoiceId))
                }
                onClick={onGenerate}
                className="flex-1 inline-flex items-center justify-center gap-2 min-h-[50px] px-5 rounded-xl bg-[#D4AF37] text-[#070B14] font-semibold text-sm hover:bg-[#E5C458] active:scale-[0.99] disabled:opacity-45 disabled:cursor-not-allowed transition-all cursor-pointer whitespace-nowrap"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Generating Voiceover...</span>
                  </>
                ) : (
                  <span>
                    {chunks.length > 1
                      ? `Generate Full Audio (${chunks.length} Sections)`
                      : 'Generate Voiceover'}
                  </span>
                )}
              </button>

              {isGenerating && (
                <button
                  type="button"
                  onClick={onCancelGeneration}
                  className="min-h-[50px] px-4 rounded-xl border border-[#1E2B45] bg-[#070B14] text-xs font-medium text-[#CBD5E1] hover:border-red-900/60 hover:text-red-300 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Generated Audio Player (immediately visible after generation) */}
      {activeRecording && (
        <section className="space-y-3 pt-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#F4F1EA]">Latest Generated Audio</h2>
            <button
              type="button"
              onClick={onOpenFullPlayer}
              className="text-xs font-medium text-[#D4AF37] hover:text-[#E5C458] cursor-pointer"
            >
              Open Full Audio Player
            </button>
          </div>
          <StudioAudioPlayer
            recording={activeRecording}
            compact
            useNastaliqForUrdu={useNastaliqForUrdu}
          />
        </section>
      )}
    </div>
  );
}
