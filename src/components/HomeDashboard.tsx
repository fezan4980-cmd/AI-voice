import { ArrowRight, AudioWaveform, Clock, Download, Mic, Play, Volume2 } from 'lucide-react';
import {
  GEMINI_PREBUILT_VOICES,
  NARRATION_TEMPLATES,
  type NarrationTemplate,
} from '../shared/studioConfig';
import type { StoredRecording } from '../lib/audioDb';

export type StudioSection =
  | 'home'
  | 'studio'
  | 'voices'
  | 'custom-voices'
  | 'voice-settings'
  | 'player'
  | 'history'
  | 'settings';

interface HomeDashboardProps {
  recordings: StoredRecording[];
  geminiConfigured: boolean;
  elevenLabsConfigured: boolean;
  customVoiceCount: number;
  onNavigate: (section: StudioSection) => void;
  onApplyTemplate: (template: NarrationTemplate) => void;
  onPlayRecording: (recording: StoredRecording) => void;
  onDownloadRecording: (recording: StoredRecording) => void;
}

const HERO_IMAGE_SRC = '/src/assets/images/studio_hero_microphone_1797262576242.jpg';

function formatShortDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

export function HomeDashboard({
  recordings,
  geminiConfigured,
  elevenLabsConfigured,
  customVoiceCount,
  onNavigate,
  onApplyTemplate,
  onPlayRecording,
  onDownloadRecording,
}: HomeDashboardProps) {
  const recentRecordings = recordings.slice(0, 4);
  const totalMinutes = recordings.reduce((acc, r) => acc + r.durationSeconds, 0) / 60;

  return (
    <div className="space-y-10 pb-6">
      {/* Studio Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-[#1E2B45] bg-[#0B1120]">
        <div className="absolute inset-0">
          <img
            src={HERO_IMAGE_SRC}
            alt="Brushed brass studio condenser microphone in a midnight navy acoustic booth"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover object-right opacity-85"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#070B14] via-[#070B14]/92 to-[#070B14]/25" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#070B14]/80 via-transparent to-transparent" />
        </div>

        <div className="relative z-10 flex flex-col justify-between gap-8 p-6 sm:p-10 lg:p-12 max-w-2xl">
          <div className="space-y-4">
            <p className="text-xs font-medium tracking-wider text-[#D4AF37]">
              Personal Voice Generation Studio · Urdu · Hindi · English · Arabic
            </p>
            <h1 className="font-display-studio text-4xl sm:text-5xl font-semibold tracking-tight text-[#F4F1EA] leading-[1.1] text-balance">
              Create Natural Human-Like AI Voices
            </h1>
            <p className="text-sm sm:text-base text-[#9BA8BF] leading-relaxed max-w-xl">
              Craft dignified Urdu documentaries, heartfelt Islamic reminders, crisp Hindi and English
              Reels, and long-form storytelling powered by Google Gemini Text-to-Speech—stored
              privately on your own device.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('studio')}
              className="inline-flex items-center justify-center gap-2.5 min-h-[46px] px-6 py-3 rounded-xl bg-[#D4AF37] text-[#070B14] font-semibold text-sm hover:bg-[#E5C458] active:scale-[0.99] transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Start Creating</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('custom-voices')}
              className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-3 rounded-xl border border-[#2A3B5E] bg-[#0B1120]/80 text-[#F4F1EA] font-medium text-sm hover:border-[#D4AF37]/60 hover:text-[#E5C458] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Mic className="w-4 h-4 text-[#D4AF37]" />
              <span>My Custom Voices</span>
            </button>
          </div>
        </div>
      </section>

      {/* Studio Metrics Strip (real local figures only) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#1E2B45] bg-[#0D1526] p-5">
          <p className="text-xs text-[#9BA8BF]">Gemini Voices Ready</p>
          <p className="mt-2 text-2xl font-semibold text-[#F4F1EA] tabular-nums">
            {GEMINI_PREBUILT_VOICES.length}
          </p>
          <p className="mt-1 text-xs text-[#7E8DA8]">
            {geminiConfigured ? 'Gemini 3.8 TTS connected' : 'Configure GEMINI_API_KEY'}
          </p>
        </div>

        <div className="rounded-xl border border-[#1E2B45] bg-[#0D1526] p-5">
          <p className="text-xs text-[#9BA8BF]">Local Recordings</p>
          <p className="mt-2 text-2xl font-semibold text-[#F4F1EA] tabular-nums">
            {recordings.length}
          </p>
          <p className="mt-1 text-xs text-[#7E8DA8]">Saved privately in browser</p>
        </div>

        <div className="rounded-xl border border-[#1E2B45] bg-[#0D1526] p-5">
          <p className="text-xs text-[#9BA8BF]">Generated Audio</p>
          <p className="mt-2 text-2xl font-semibold text-[#F4F1EA] tabular-nums">
            {totalMinutes < 1 && recordings.length > 0
              ? `${Math.round(totalMinutes * 60)}s`
              : `${totalMinutes.toFixed(1)} min`}
          </p>
          <p className="mt-1 text-xs text-[#7E8DA8]">MP3 ready for export</p>
        </div>

        <div className="rounded-xl border border-[#1E2B45] bg-[#0D1526] p-5">
          <p className="text-xs text-[#9BA8BF]">Custom Cloned Voices</p>
          <p className="mt-2 text-2xl font-semibold text-[#F4F1EA] tabular-nums">
            {customVoiceCount}
          </p>
          <p className="mt-1 text-xs text-[#7E8DA8]">
            {elevenLabsConfigured ? 'ElevenLabs cloning active' : 'Optional provider setup'}
          </p>
        </div>
      </section>

      {/* Quick-Launch Narration Presets */}
      <section className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display-studio text-2xl sm:text-3xl font-semibold text-[#F4F1EA]">
              Studio Narration Presets
            </h2>
            <p className="mt-1 text-sm text-[#9BA8BF]">
              Load a curated voice, emotional style, and script template directly into the studio.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('voices')}
            className="text-sm font-medium text-[#D4AF37] hover:text-[#E5C458] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Browse all voices
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {NARRATION_TEMPLATES.map((template) => {
            const isRtl = template.language === 'ur' || template.language === 'ar';
            return (
              <div
                key={template.id}
                className="group flex flex-col justify-between rounded-xl border border-[#1E2B45] bg-[#0D1526] p-5 hover:border-[#D4AF37]/50 transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#9BA8BF]">
                    <span className="text-[#D4AF37] font-medium">{template.category}</span>
                    <span>
                      {template.voiceId} · {template.style}
                    </span>
                  </div>

                  <h3 className="text-base font-semibold text-[#F4F1EA]">{template.title}</h3>

                  <p
                    dir={isRtl ? 'rtl' : 'ltr'}
                    className={`text-sm text-[#A9B5CA] line-clamp-2 ${
                      template.language === 'ur'
                        ? 'font-urdu-nastaliq text-base'
                        : template.language === 'ar'
                          ? 'font-arabic-naskh text-base'
                          : template.language === 'hi'
                            ? 'font-hindi-devanagari'
                            : 'leading-relaxed'
                    }`}
                  >
                    {template.sampleText}
                  </p>
                </div>

                <div className="mt-5 pt-4 border-t border-[#1A253D] flex items-center justify-between gap-3">
                  <span className="text-xs text-[#7E8DA8] truncate">
                    {template.model === 'gemini-3.8-flash-tts'
                      ? 'Gemini 3.8 Flash TTS'
                      : 'Gemini 3.8 Flash Lite TTS'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onApplyTemplate(template)}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-2 rounded-lg bg-[#162138] text-[#F4F1EA] text-xs font-medium hover:bg-[#D4AF37] hover:text-[#070B14] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <span>Open in Studio</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Two Generation Modes & Recent Recordings Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Recent Local Audio */}
        <div className="lg:col-span-7 rounded-xl border border-[#1E2B45] bg-[#0D1526] p-6 flex flex-col">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#1A253D]">
            <div>
              <h2 className="text-lg font-semibold text-[#F4F1EA]">Recent Voiceovers</h2>
              <p className="text-xs text-[#9BA8BF] mt-0.5">
                Stored strictly in your browser&apos;s local IndexedDB storage
              </p>
            </div>
            {recordings.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('history')}
                className="text-xs font-medium text-[#D4AF37] hover:text-[#E5C458] cursor-pointer whitespace-nowrap shrink-0"
              >
                View all ({recordings.length})
              </button>
            )}
          </div>

          {recentRecordings.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-10 px-4">
              <div className="w-12 h-12 rounded-xl bg-[#162138] flex items-center justify-center text-[#D4AF37] mb-3">
                <AudioWaveform className="w-6 h-6" />
              </div>
              <p className="text-sm font-medium text-[#F4F1EA]">No recordings yet</p>
              <p className="text-xs text-[#9BA8BF] mt-1 max-w-xs">
                Generate your first Urdu, Hindi, English, or Arabic narration to listen and export
                as MP3.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('studio')}
                className="mt-4 min-h-[42px] px-4 py-2 rounded-lg bg-[#D4AF37] text-[#070B14] text-xs font-semibold hover:bg-[#E5C458] transition-colors cursor-pointer"
              >
                Create First Voiceover
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#1A253D] mt-1">
              {recentRecordings.map((rec) => (
                <div
                  key={rec.id}
                  className="py-3.5 flex items-center justify-between gap-3 hover:bg-[#111B30]/60 px-2 -mx-2 rounded-lg transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <p
                      dir={rec.language === 'ur' || rec.language === 'ar' ? 'rtl' : 'ltr'}
                      className={`text-sm font-medium text-[#F4F1EA] truncate ${
                        rec.language === 'ur' ? 'font-urdu-nastaliq text-base leading-normal' : ''
                      }`}
                    >
                      {rec.title}
                    </p>
                    <p className="text-xs text-[#8D9BB5] mt-0.5 tabular-nums">
                      {rec.voiceName} · {rec.language.toUpperCase()} ·{' '}
                      {formatShortDuration(rec.durationSeconds)} ·{' '}
                      {rec.mode === 'custom' ? 'Custom Voice' : 'Gemini TTS'}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onPlayRecording(rec)}
                      aria-label={`Play ${rec.title}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-[#162138] text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#070B14] transition-colors cursor-pointer"
                    >
                      <Play className="w-4 h-4 fill-current" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDownloadRecording(rec)}
                      aria-label={`Download ${rec.title}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-[#1E2B45] text-[#CBD5E1] hover:border-[#D4AF37]/60 hover:text-[#E5C458] transition-colors cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Two Dedicated Generation Engines */}
        <div className="lg:col-span-5 rounded-xl border border-[#1E2B45] bg-[#0D1526] p-6 flex flex-col justify-between gap-5">
          <div>
            <h2 className="text-lg font-semibold text-[#F4F1EA]">Two Dedicated Voice Modes</h2>
            <p className="text-xs text-[#9BA8BF] mt-1">
              Standard Gemini synthesis and custom voice cloning stay cleanly separated.
            </p>
          </div>

          <div className="space-y-4 flex-1">
            <div className="pb-4 border-b border-[#1A253D] space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#F4F1EA]">
                  <Volume2 className="w-4 h-4 text-[#D4AF37]" />
                  <span>Gemini 3.8 TTS Mode</span>
                </div>
                <span className="text-xs text-[#9BA8BF]">
                  {geminiConfigured ? 'Ready' : 'Key Required'}
                </span>
              </div>
              <p className="text-xs text-[#9BA8BF] leading-relaxed">
                Uses official Google Gemini 3.8 TTS models with expressive custom instructions,
                authentic Urdu/Hindi/English/Arabic delivery, automatic long-text chunking, and
                local MP3 conversion.
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#F4F1EA]">
                  <Mic className="w-4 h-4 text-[#D4AF37]" />
                  <span>Personal Voice Cloning Mode</span>
                </div>
                <span className="text-xs text-[#9BA8BF]">
                  {elevenLabsConfigured ? 'Connected' : 'Optional Setup'}
                </span>
              </div>
              <p className="text-xs text-[#9BA8BF] leading-relaxed">
                Record or upload your own voice sample with explicit consent to build a reusable
                custom voice via ElevenLabs Instant Voice Cloning API.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-[#7E8DA8] pt-2 border-t border-[#1A253D]">
            <Clock className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
            <span>Personal use only · No accounts · Local IndexedDB storage</span>
          </div>
        </div>
      </section>
    </div>
  );
}
