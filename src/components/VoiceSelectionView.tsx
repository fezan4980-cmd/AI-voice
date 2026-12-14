import { useRef, useState } from 'react';
import { Check, Loader2, Mic, Play, Square, Volume2, AlertCircle } from 'lucide-react';
import {
  GEMINI_PREBUILT_VOICES,
  type CustomClonedVoice,
  type GeminiVoiceName,
  type GenerationMode,
  type ResolvedLanguage,
} from '../shared/studioConfig';
import { base64ToUint8Array } from '../lib/audioEncoder';

interface VoiceSelectionViewProps {
  selectedMode: GenerationMode;
  selectedGeminiVoice: GeminiVoiceName;
  selectedCustomVoiceId: string;
  customVoices: CustomClonedVoice[];
  elevenLabsConfigured: boolean;
  onSelectGeminiVoice: (voiceId: GeminiVoiceName) => void;
  onSelectCustomVoice: (voiceId: string) => void;
  onGoToCustomVoices: () => void;
  onGoToStudio: () => void;
}

export function VoiceSelectionView({
  selectedMode,
  selectedGeminiVoice,
  selectedCustomVoiceId,
  customVoices,
  elevenLabsConfigured,
  onSelectGeminiVoice,
  onSelectCustomVoice,
  onGoToCustomVoices,
  onGoToStudio,
}: VoiceSelectionViewProps) {
  const [genderFilter, setGenderFilter] = useState<'all' | 'male' | 'female'>('all');
  const [previewLang, setPreviewLang] = useState<ResolvedLanguage>('ur');
  const [loadingPreviewVoice, setLoadingPreviewVoice] = useState<string | null>(null);
  const [playingVoice, setPlayingVoice] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const previewCacheRef = useRef<Map<string, string>>(new Map());
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const stopPreview = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setPlayingVoice(null);
  };

  const handlePreviewGeminiVoice = async (voiceId: GeminiVoiceName) => {
    setPreviewError(null);
    const cacheKey = `${voiceId}:${previewLang}`;

    if (playingVoice === cacheKey) {
      stopPreview();
      return;
    }

    stopPreview();

    const cachedUrl = previewCacheRef.current.get(cacheKey);
    if (cachedUrl) {
      const audio = new Audio(cachedUrl);
      audioRef.current = audio;
      setPlayingVoice(cacheKey);
      audio.onended = () => setPlayingVoice(null);
      audio.onerror = () => {
        setPlayingVoice(null);
        setPreviewError('Could not play cached voice preview.');
      };
      await audio.play();
      return;
    }

    setLoadingPreviewVoice(voiceId);
    try {
      const res = await fetch('/api/tts/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ voiceName: voiceId, language: previewLang }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not generate voice preview.');
      }

      const bytes = base64ToUint8Array(data.audioBase64);
      const blob = new Blob([new Uint8Array(bytes)], { type: data.mimeType || 'audio/wav' });
      const url = URL.createObjectURL(blob);
      previewCacheRef.current.set(cacheKey, url);

      const audio = new Audio(url);
      audioRef.current = audio;
      setPlayingVoice(cacheKey);
      audio.onended = () => setPlayingVoice(null);
      await audio.play();
    } catch (err) {
      setPreviewError(
        err instanceof Error ? err.message : 'Preview request failed. Check your connection.',
      );
    } finally {
      setLoadingPreviewVoice(null);
    }
  };

  const filteredGeminiVoices = GEMINI_PREBUILT_VOICES.filter((v) =>
    genderFilter === 'all' ? true : v.gender === genderFilter,
  );

  return (
    <div className="space-y-8 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display-studio text-3xl sm:text-4xl font-semibold text-[#F4F1EA]">
            Voice Selection
          </h1>
          <p className="mt-1 text-sm text-[#9BA8BF]">
            Audition official Google Gemini 3.8 TTS voices in Urdu, Hindi, English, or Arabic, or
            select one of your saved custom voices.
          </p>
        </div>

        <button
          type="button"
          onClick={onGoToStudio}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#D4AF37] text-[#070B14] text-sm font-semibold hover:bg-[#E5C458] transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          Use in Text to Speech
        </button>
      </div>

      {/* Filter & Preview Language Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-xl border border-[#1E2B45] bg-[#0D1526] p-4">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#070B14] border border-[#1A253D] self-start">
          {(
            [
              { id: 'all', label: 'All Voices' },
              { id: 'male', label: 'Male Narration' },
              { id: 'female', label: 'Female Narration' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setGenderFilter(tab.id)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                genderFilter === tab.id
                  ? 'bg-[#D4AF37] text-[#070B14] font-semibold'
                  : 'text-[#9BA8BF] hover:text-[#F4F1EA]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs text-[#9BA8BF]">Preview language:</span>
          {(
            [
              { id: 'ur', label: 'Urdu (اردو)' },
              { id: 'hi', label: 'Hindi' },
              { id: 'en', label: 'English' },
              { id: 'ar', label: 'Arabic' },
            ] as const
          ).map((lang) => (
            <button
              key={lang.id}
              type="button"
              onClick={() => {
                stopPreview();
                setPreviewLang(lang.id);
              }}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                previewLang === lang.id
                  ? 'border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[#E5C458]'
                  : 'border-[#1E2B45] bg-[#070B14] text-[#9BA8BF] hover:text-[#F4F1EA]'
              }`}
            >
              {lang.label}
            </button>
          ))}
        </div>
      </div>

      {previewError && (
        <div className="rounded-xl border border-red-900/60 bg-red-950/40 px-4 py-3 text-sm text-red-200 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
          <span>{previewError}</span>
        </div>
      )}

      {/* Official Gemini Prebuilt Voices Grid */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#F4F1EA]">
            Official Google Gemini 3.8 TTS Voices
          </h2>
          <span className="text-xs text-[#8D9BB5]">
            5 verified Gemini prebuilt voices · Real API previews
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredGeminiVoices.map((voice) => {
            const isSelected = selectedMode === 'gemini' && selectedGeminiVoice === voice.id;
            const cacheKey = `${voice.id}:${previewLang}`;
            const isPlayingThis = playingVoice === cacheKey;
            const isLoadingThis = loadingPreviewVoice === voice.id;
            const isRtl = previewLang === 'ur' || previewLang === 'ar';

            return (
              <div
                key={voice.id}
                className={`rounded-xl border p-5 flex flex-col justify-between gap-4 transition-colors ${
                  isSelected
                    ? 'border-[#D4AF37] bg-[#121C32]'
                    : 'border-[#1E2B45] bg-[#0D1526] hover:border-[#2E4166]'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-[#D4AF37] font-medium">{voice.category}</p>
                      <h3 className="text-lg font-semibold text-[#F4F1EA] mt-0.5">{voice.name}</h3>
                      <p className="text-xs text-[#8D9BB5] mt-0.5">
                        {voice.gender === 'male' ? 'Male' : 'Female'} · {voice.archetype}
                      </p>
                    </div>

                    {isSelected && (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#D4AF37]">
                        <Check className="w-4 h-4" />
                        <span>Active</span>
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-[#A9B5CA] leading-relaxed">{voice.description}</p>

                  <p className="text-xs text-[#7E8DA8]">
                    Best for: {voice.bestFor.join(' · ')}
                  </p>

                  <div
                    dir={isRtl ? 'rtl' : 'ltr'}
                    className={`rounded-lg bg-[#070B14] border border-[#1A253D] px-3 py-2.5 text-xs text-[#CBD5E1] ${
                      previewLang === 'ur'
                        ? 'font-urdu-nastaliq text-sm leading-loose'
                        : previewLang === 'ar'
                          ? 'font-arabic-naskh text-sm'
                          : ''
                    }`}
                  >
                    {voice.previewText[previewLang]}
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-[#1A253D]">
                  <button
                    type="button"
                    disabled={isLoadingThis}
                    onClick={() => handlePreviewGeminiVoice(voice.id)}
                    className="inline-flex items-center justify-center gap-2 min-h-[42px] px-3.5 rounded-lg border border-[#1E2B45] bg-[#070B14] text-xs font-medium text-[#F4F1EA] hover:border-[#D4AF37]/60 hover:text-[#E5C458] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {isLoadingThis ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D4AF37]" />
                        <span>Generating...</span>
                      </>
                    ) : isPlayingThis ? (
                      <>
                        <Square className="w-3.5 h-3.5 fill-current text-[#D4AF37]" />
                        <span>Stop</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5 fill-current text-[#D4AF37]" />
                        <span>Preview</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectGeminiVoice(voice.id)}
                    className={`flex-1 min-h-[42px] px-3.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      isSelected
                        ? 'bg-[#D4AF37]/20 text-[#E5C458] border border-[#D4AF37]/40'
                        : 'bg-[#162138] text-[#F4F1EA] hover:bg-[#D4AF37] hover:text-[#070B14]'
                    }`}
                  >
                    {isSelected ? 'Selected Voice' : 'Select Voice'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Saved Custom Cloned Voices Section */}
      <section className="space-y-4 pt-4 border-t border-[#1A253D]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#F4F1EA]">My Saved Custom Voices</h2>
            <p className="text-xs text-[#9BA8BF] mt-0.5">
              Reusable personal cloned voices created via ElevenLabs Instant Voice Cloning mode.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToCustomVoices}
            className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-lg border border-[#D4AF37]/50 text-[#E5C458] text-xs font-medium hover:bg-[#D4AF37] hover:text-[#070B14] transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto"
          >
            <Mic className="w-3.5 h-3.5" />
            <span>Manage Custom Voices</span>
          </button>
        </div>

        {customVoices.length === 0 ? (
          <div className="rounded-xl border border-[#1E2B45] bg-[#0D1526] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <Volume2 className="w-5 h-5 text-[#D4AF37] shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-[#F4F1EA]">
                  {elevenLabsConfigured
                    ? 'No custom cloned voices saved yet'
                    : 'Custom Voice Cloning is ready for optional setup'}
                </p>
                <p className="text-xs text-[#9BA8BF] mt-1">
                  {elevenLabsConfigured
                    ? 'Record or upload your own voice in My Custom Voices to create a reusable personal voice.'
                    : 'Gemini TTS does not clone personal voice samples directly. Open My Custom Voices to record local samples and view ElevenLabs API setup.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onGoToCustomVoices}
              className="min-h-[42px] px-4 rounded-lg bg-[#162138] text-[#F4F1EA] text-xs font-semibold hover:bg-[#D4AF37] hover:text-[#070B14] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Open My Custom Voices
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {customVoices.map((cv) => {
              const isSelected = selectedMode === 'custom' && selectedCustomVoiceId === cv.voiceId;
              return (
                <div
                  key={cv.voiceId}
                  className={`rounded-xl border p-5 flex flex-col justify-between gap-4 ${
                    isSelected
                      ? 'border-[#D4AF37] bg-[#121C32]'
                      : 'border-[#1E2B45] bg-[#0D1526]'
                  }`}
                >
                  <div>
                    <p className="text-xs text-[#D4AF37] font-medium">Custom Cloned Voice</p>
                    <h3 className="text-base font-semibold text-[#F4F1EA] mt-1">{cv.name}</h3>
                    <p className="text-xs text-[#9BA8BF] mt-1">{cv.description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectCustomVoice(cv.voiceId)}
                    className={`min-h-[42px] w-full rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#D4AF37]/20 text-[#E5C458] border border-[#D4AF37]/40'
                        : 'bg-[#162138] text-[#F4F1EA] hover:bg-[#D4AF37] hover:text-[#070B14]'
                    }`}
                  >
                    {isSelected ? 'Selected for Custom Mode' : 'Use Custom Voice'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
