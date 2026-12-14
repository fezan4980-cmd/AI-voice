import { Info, SlidersHorizontal, Volume2, Mic } from 'lucide-react';
import {
  CUSTOM_INSTRUCTION_PRESETS,
  GEMINI_PREBUILT_VOICES,
  GEMINI_TTS_MODELS,
  LANGUAGE_OPTIONS,
  SPEAKING_PACES,
  SPEAKING_STYLES,
  type CustomVoiceSettings,
  type GeminiTtsModel,
  type GeminiVoiceName,
  type GenerationMode,
  type SpeakingPaceId,
  type SpeakingStyleId,
  type SupportedLanguage,
} from '../shared/studioConfig';

interface VoiceSettingsViewProps {
  mode: GenerationMode;
  geminiModel: GeminiTtsModel;
  geminiVoice: GeminiVoiceName;
  language: SupportedLanguage;
  speakingStyle: SpeakingStyleId;
  speakingPace: SpeakingPaceId;
  customInstruction: string;
  customVoiceSettings: CustomVoiceSettings;
  onChangeMode: (mode: GenerationMode) => void;
  onChangeGeminiModel: (model: GeminiTtsModel) => void;
  onChangeGeminiVoice: (voice: GeminiVoiceName) => void;
  onChangeLanguage: (lang: SupportedLanguage) => void;
  onChangeStyle: (style: SpeakingStyleId) => void;
  onChangePace: (pace: SpeakingPaceId) => void;
  onChangeCustomInstruction: (instruction: string) => void;
  onChangeCustomVoiceSettings: (settings: CustomVoiceSettings) => void;
  onGoToStudio: () => void;
}

export function VoiceSettingsView({
  mode,
  geminiModel,
  geminiVoice,
  language,
  speakingStyle,
  speakingPace,
  customInstruction,
  customVoiceSettings,
  onChangeMode,
  onChangeGeminiModel,
  onChangeGeminiVoice,
  onChangeLanguage,
  onChangeStyle,
  onChangePace,
  onChangeCustomInstruction,
  onChangeCustomVoiceSettings,
  onGoToStudio,
}: VoiceSettingsViewProps) {
  return (
    <div className="space-y-8 max-w-5xl pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display-studio text-3xl sm:text-4xl font-semibold text-[#F4F1EA]">
            Voice Settings
          </h1>
          <p className="mt-1 text-sm text-[#9BA8BF]">
            Every control below maps directly to real API parameters supported by your active
            generation mode.
          </p>
        </div>

        <button
          type="button"
          onClick={onGoToStudio}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#D4AF37] text-[#070B14] text-sm font-semibold hover:bg-[#E5C458] transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          Apply in Text to Speech
        </button>
      </div>

      {/* Mode Switcher */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0D1526] border border-[#1E2B45] max-w-md">
        <button
          type="button"
          onClick={() => onChangeMode('gemini')}
          className={`flex-1 inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            mode === 'gemini'
              ? 'bg-[#D4AF37] text-[#070B14]'
              : 'text-[#9BA8BF] hover:text-[#F4F1EA]'
          }`}
        >
          <Volume2 className="w-4 h-4" />
          <span>Gemini TTS Controls</span>
        </button>
        <button
          type="button"
          onClick={() => onChangeMode('custom')}
          className={`flex-1 inline-flex items-center justify-center gap-2 min-h-[42px] px-4 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
            mode === 'custom'
              ? 'bg-[#D4AF37] text-[#070B14]'
              : 'text-[#9BA8BF] hover:text-[#F4F1EA]'
          }`}
        >
          <Mic className="w-4 h-4" />
          <span>Custom Voice Controls</span>
        </button>
      </div>

      {mode === 'gemini' ? (
        <div className="space-y-6">
          {/* Model, Voice, Language */}
          <section className="rounded-xl border border-[#1E2B45] bg-[#0D1526] p-6 space-y-6">
            <h2 className="text-base font-semibold text-[#F4F1EA]">
              Gemini Model, Voice &amp; Language
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {GEMINI_TTS_MODELS.map((m) => {
                const active = geminiModel === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onChangeGeminiModel(m.id)}
                    className={`text-left rounded-xl border p-4 transition-colors cursor-pointer ${
                      active
                        ? 'border-[#D4AF37] bg-[#131E36]'
                        : 'border-[#1E2B45] bg-[#070B14] hover:border-[#2E4166]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#F4F1EA]">{m.name}</span>
                      {active && (
                        <span className="text-xs font-medium text-[#D4AF37]">Selected</span>
                      )}
                    </div>
                    <p className="mt-1.5 text-xs text-[#9BA8BF] leading-relaxed">{m.summary}</p>
                    <p className="mt-2 text-xs text-[#7E8DA8]">Best for: {m.recommendedFor}</p>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#1A253D]">
              <div className="space-y-2">
                <label htmlFor="vs-voice" className="block text-xs font-medium text-[#9BA8BF]">
                  Gemini Prebuilt Voice
                </label>
                <select
                  id="vs-voice"
                  value={geminiVoice}
                  onChange={(e) => onChangeGeminiVoice(e.target.value as GeminiVoiceName)}
                  className="w-full min-h-[44px] rounded-xl border border-[#1E2B45] bg-[#070B14] px-3.5 text-sm text-[#F4F1EA]"
                >
                  {GEMINI_PREBUILT_VOICES.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} — {v.category} ({v.gender === 'male' ? 'Male' : 'Female'})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <label htmlFor="vs-lang" className="block text-xs font-medium text-[#9BA8BF]">
                  Narration Language
                </label>
                <select
                  id="vs-lang"
                  value={language}
                  onChange={(e) => onChangeLanguage(e.target.value as SupportedLanguage)}
                  className="w-full min-h-[44px] rounded-xl border border-[#1E2B45] bg-[#070B14] px-3.5 text-sm text-[#F4F1EA]"
                >
                  {LANGUAGE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label} ({opt.nativeLabel})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          {/* Emotional Speaking Style */}
          <section className="rounded-xl border border-[#1E2B45] bg-[#0D1526] p-6 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-[#F4F1EA]">Emotional Speaking Style</h2>
              <p className="text-xs text-[#9BA8BF] mt-0.5">
                Sent directly to Gemini&apos;s <span className="font-mono">speechMetadata.style</span>{' '}
                to shape tone, cadence, and emotional expression.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
              {SPEAKING_STYLES.map((style) => {
                const active = speakingStyle === style.id;
                return (
                  <button
                    key={style.id}
                    type="button"
                    onClick={() => onChangeStyle(style.id)}
                    className={`min-h-[68px] text-left rounded-xl border p-3 transition-colors cursor-pointer ${
                      active
                        ? 'border-[#D4AF37] bg-[#D4AF37]/12 text-[#F4F1EA]'
                        : 'border-[#1E2B45] bg-[#070B14] text-[#CBD5E1] hover:border-[#2E4166]'
                    }`}
                  >
                    <p className={`text-xs font-semibold ${active ? 'text-[#E5C458]' : ''}`}>
                      {style.label}
                    </p>
                    <p className="mt-1 text-[11px] text-[#8D9BB5] line-clamp-2">
                      {style.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Speaking Speed / Pace */}
          <section className="rounded-xl border border-[#1E2B45] bg-[#0D1526] p-6 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-[#F4F1EA]">Speaking Speed &amp; Cadence</h2>
              <p className="text-xs text-[#9BA8BF] mt-0.5">
                Guides Gemini TTS generation tempo and pause length naturally without audio distortion.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {SPEAKING_PACES.map((pace) => {
                const active = speakingPace === pace.id;
                return (
                  <button
                    key={pace.id}
                    type="button"
                    onClick={() => onChangePace(pace.id)}
                    className={`min-h-[58px] rounded-xl border px-3 py-2.5 text-center transition-colors cursor-pointer ${
                      active
                        ? 'border-[#D4AF37] bg-[#D4AF37]/12'
                        : 'border-[#1E2B45] bg-[#070B14] hover:border-[#2E4166]'
                    }`}
                  >
                    <p
                      className={`text-xs font-semibold ${
                        active ? 'text-[#E5C458]' : 'text-[#F4F1EA]'
                      }`}
                    >
                      {pace.label}
                    </p>
                    <p className="text-[11px] font-mono text-[#8D9BB5] tabular-nums mt-0.5">
                      {pace.rateLabel}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Custom Voice Instructions */}
          <section className="rounded-xl border border-[#1E2B45] bg-[#0D1526] p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-[#F4F1EA]">Custom Voice Instructions</h2>
                <p className="text-xs text-[#9BA8BF] mt-0.5">
                  Describe vocal depth, maturity, pauses, and pronunciation nuances. Directly
                  influences Gemini&apos;s generated audio.
                </p>
              </div>
              {customInstruction.trim() && (
                <button
                  type="button"
                  onClick={() => onChangeCustomInstruction('')}
                  className="text-xs text-[#9BA8BF] hover:text-[#E5C458] cursor-pointer self-start sm:self-auto"
                >
                  Clear instruction
                </button>
              )}
            </div>

            <textarea
              rows={4}
              maxLength={600}
              value={customInstruction}
              onChange={(e) => onChangeCustomInstruction(e.target.value)}
              placeholder='Example: "Speak in a deep, mature male voice. Maintain a serious and respectful tone. Use natural pauses and clear Urdu pronunciation. Sound like a professional Islamic documentary narrator."'
              className="w-full rounded-xl border border-[#1E2B45] bg-[#070B14] p-4 text-sm text-[#F4F1EA] placeholder:text-[#63728F] leading-relaxed"
            />

            <div className="space-y-2">
              <p className="text-xs text-[#8D9BB5]">One-click direction presets:</p>
              <div className="flex flex-wrap gap-2">
                {CUSTOM_INSTRUCTION_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => onChangeCustomInstruction(preset.instruction)}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-[#1E2B45] bg-[#070B14] text-xs text-[#CBD5E1] hover:border-[#D4AF37]/60 hover:text-[#E5C458] transition-colors cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Honest API Limitation Note for Pitch */}
            <div className="rounded-xl border border-[#1E2B45] bg-[#0A101F] p-4 flex items-start gap-3">
              <Info className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
              <div className="text-xs text-[#9BA8BF] leading-relaxed">
                <span className="text-[#F4F1EA] font-medium">Note on Pitch Control:</span> Google
                Gemini 3.8 TTS does not expose a separate numeric pitch slider in{' '}
                <span className="font-mono">speechConfig</span>. Instead, vocal depth and resonance
                are genuinely controlled by selecting a deeper voice (such as{' '}
                <span className="text-[#F4F1EA]">Charon</span> or{' '}
                <span className="text-[#F4F1EA]">Fenrir</span>) combined with vocal depth
                instructions above (e.g. &ldquo;deep, mature baritone&rdquo;). No non-functional
                pitch slider is shown.
              </div>
            </div>
          </section>
        </div>
      ) : (
        /* Custom Cloned Voice Parameters (Real ElevenLabs voice_settings) */
        <section className="rounded-xl border border-[#1E2B45] bg-[#0D1526] p-6 space-y-6">
          <div className="flex items-start gap-3">
            <SlidersHorizontal className="w-5 h-5 text-[#D4AF37] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-semibold text-[#F4F1EA]">
                Custom Cloned Voice Parameters (ElevenLabs Multilingual v2)
              </h2>
              <p className="text-xs text-[#9BA8BF] mt-1">
                These controls map directly to ElevenLabs&apos;{' '}
                <span className="font-mono">voice_settings</span> API parameters when generating
                speech with one of your saved custom voices.
              </p>
            </div>
          </div>

          <div className="space-y-5">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="cv-stability" className="font-medium text-[#F4F1EA]">
                  Voice Stability
                </label>
                <span className="font-mono text-[#D4AF37] tabular-nums">
                  {Math.round(customVoiceSettings.stability * 100)}%
                </span>
              </div>
              <input
                id="cv-stability"
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={customVoiceSettings.stability}
                onChange={(e) =>
                  onChangeCustomVoiceSettings({
                    ...customVoiceSettings,
                    stability: Number(e.target.value),
                  })
                }
                className="studio-slider w-full"
              />
              <p className="text-xs text-[#7E8DA8]">
                Lower values allow more emotional variation; higher values keep delivery steady and
                consistent across long narration.
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="cv-similarity" className="font-medium text-[#F4F1EA]">
                  Similarity Boost
                </label>
                <span className="font-mono text-[#D4AF37] tabular-nums">
                  {Math.round(customVoiceSettings.similarityBoost * 100)}%
                </span>
              </div>
              <input
                id="cv-similarity"
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={customVoiceSettings.similarityBoost}
                onChange={(e) =>
                  onChangeCustomVoiceSettings({
                    ...customVoiceSettings,
                    similarityBoost: Number(e.target.value),
                  })
                }
                className="studio-slider w-full"
              />
              <p className="text-xs text-[#7E8DA8]">
                Controls how closely the generated voice adheres to your original uploaded recording.
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="cv-style" className="font-medium text-[#F4F1EA]">
                  Style Exaggeration
                </label>
                <span className="font-mono text-[#D4AF37] tabular-nums">
                  {Math.round(customVoiceSettings.style * 100)}%
                </span>
              </div>
              <input
                id="cv-style"
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={customVoiceSettings.style}
                onChange={(e) =>
                  onChangeCustomVoiceSettings({
                    ...customVoiceSettings,
                    style: Number(e.target.value),
                  })
                }
                className="studio-slider w-full"
              />
              <p className="text-xs text-[#7E8DA8]">
                Amplifies the expressiveness captured in your sample recording (0%–35% recommended
                for natural documentaries).
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="cv-speed" className="font-medium text-[#F4F1EA]">
                  Speaking Speed
                </label>
                <span className="font-mono text-[#D4AF37] tabular-nums">
                  {customVoiceSettings.speed.toFixed(2)}×
                </span>
              </div>
              <input
                id="cv-speed"
                type="range"
                min={0.7}
                max={1.2}
                step={0.05}
                value={customVoiceSettings.speed}
                onChange={(e) =>
                  onChangeCustomVoiceSettings({
                    ...customVoiceSettings,
                    speed: Number(e.target.value),
                  })
                }
                className="studio-slider w-full"
              />
              <p className="text-xs text-[#7E8DA8]">
                Supported native ElevenLabs range: 0.70× (measured/slow) to 1.20× (brisk).
              </p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
