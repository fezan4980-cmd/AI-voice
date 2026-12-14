import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioWaveform,
  FileAudio,
  History,
  Home,
  Menu,
  Mic,
  MoreHorizontal,
  Settings,
  SlidersHorizontal,
  Users,
  X,
} from 'lucide-react';
import {
  GEMINI_PREBUILT_VOICES,
  detectLanguageFromText,
  type CustomClonedVoice,
  type CustomVoiceSettings,
  type GeminiTtsModel,
  type GeminiVoiceName,
  type GenerationMode,
  type NarrationTemplate,
  type ResolvedLanguage,
  type SpeakingPaceId,
  type SpeakingStyleId,
  type SupportedLanguage,
} from './shared/studioConfig';
import {
  clearAllRecordings,
  clearAllVoiceSamples,
  deleteRecording,
  deleteVoiceSample,
  listRecordings,
  listVoiceSamples,
  saveRecording,
  saveVoiceSample,
  type StoredRecording,
  type StoredVoiceSample,
} from './lib/audioDb';
import {
  generateMeaningfulMp3Filename,
  stitchGeminiWavChunksToMp3,
  stitchMp3Chunks,
  triggerBlobDownload,
} from './lib/audioEncoder';
import { splitTextIntoChunks } from './lib/textChunker';
import { parseJsonResponse } from './lib/apiClient';
import { HomeDashboard, type StudioSection } from './components/HomeDashboard';
import {
  TextToSpeechStudio,
  type GenerationProgress,
  type StudioErrorState,
} from './components/TextToSpeechStudio';
import { VoiceSelectionView } from './components/VoiceSelectionView';
import { VoiceSettingsView } from './components/VoiceSettingsView';
import { StudioAudioPlayer } from './components/StudioAudioPlayer';
import { HistoryView } from './components/HistoryView';
import { SettingsView, type StudioPreferences } from './components/SettingsView';
import { CustomVoicesView } from './components/CustomVoicesView';

const PREFS_STORAGE_KEY = 'ashfaq_voice_studio_prefs_v1';

const DEFAULT_PREFERENCES: StudioPreferences = {
  defaultLanguage: 'auto',
  defaultGeminiModel: 'gemini-3.8-flash-lite-tts',
  useNastaliqForUrdu: true,
  chunkTargetChars: 900,
};

const NAV_ITEMS: Array<{
  id: StudioSection;
  label: string;
  shortLabel: string;
  icon: typeof Home;
}> = [
  { id: 'home', label: 'Home Dashboard', shortLabel: 'Home', icon: Home },
  { id: 'studio', label: 'Text to Speech', shortLabel: 'Create', icon: AudioWaveform },
  { id: 'voices', label: 'Voice Selection', shortLabel: 'Voices', icon: Users },
  { id: 'custom-voices', label: 'My Custom Voices', shortLabel: 'My Voice', icon: Mic },
  { id: 'voice-settings', label: 'Voice Settings', shortLabel: 'Tuning', icon: SlidersHorizontal },
  { id: 'player', label: 'Audio Player', shortLabel: 'Player', icon: FileAudio },
  { id: 'history', label: 'Download History', shortLabel: 'History', icon: History },
  { id: 'settings', label: 'Settings', shortLabel: 'Settings', icon: Settings },
];

function loadSavedPreferences(): StudioPreferences {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_PREFERENCES,
      ...parsed,
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export default function App() {
  const [section, setSection] = useState<StudioSection>('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Preferences
  const [preferences, setPreferences] = useState<StudioPreferences>(() => loadSavedPreferences());

  // Server capability flags
  const [geminiConfigured, setGeminiConfigured] = useState(true);
  const [elevenLabsConfigured, setElevenLabsConfigured] = useState(false);

  // Studio generation state
  const [mode, setMode] = useState<GenerationMode>('gemini');
  const [text, setText] = useState('');
  const [language, setLanguage] = useState<SupportedLanguage>(() => loadSavedPreferences().defaultLanguage);
  const [geminiModel, setGeminiModel] = useState<GeminiTtsModel>(
    () => loadSavedPreferences().defaultGeminiModel,
  );
  const [geminiVoice, setGeminiVoice] = useState<GeminiVoiceName>('Charon');
  const [speakingStyle, setSpeakingStyle] = useState<SpeakingStyleId>('documentary');
  const [speakingPace, setSpeakingPace] = useState<SpeakingPaceId>('slow');
  const [customInstruction, setCustomInstruction] = useState(
    'Speak in a deep, mature male voice. Maintain a serious and respectful tone. Use natural pauses and clear Urdu pronunciation. Sound like a professional Islamic documentary narrator.',
  );

  // Custom voice state
  const [customVoices, setCustomVoices] = useState<CustomClonedVoice[]>([]);
  const [selectedCustomVoiceId, setSelectedCustomVoiceId] = useState('');
  const [customVoiceSettings, setCustomVoiceSettings] = useState<CustomVoiceSettings>({
    stability: 0.55,
    similarityBoost: 0.78,
    style: 0.2,
    speed: 1.0,
  });
  const [isLoadingCustomVoices, setIsLoadingCustomVoices] = useState(false);
  const [customVoicesError, setCustomVoicesError] = useState<string | null>(null);

  // Local IndexedDB state
  const [recordings, setRecordings] = useState<StoredRecording[]>([]);
  const [localSamples, setLocalSamples] = useState<StoredVoiceSample[]>([]);
  const [activeRecording, setActiveRecording] = useState<StoredRecording | null>(null);

  // Generation progress & error
  const [isGenerating, setIsGenerating] = useState(false);
  const [progress, setProgress] = useState<GenerationProgress | null>(null);
  const [studioError, setStudioError] = useState<StudioErrorState | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Load initial API status, custom voices, and local IndexedDB archives
  const refreshCustomVoices = useCallback(async () => {
    setIsLoadingCustomVoices(true);
    setCustomVoicesError(null);
    try {
      const res = await fetch('/api/custom-voices', { cache: 'no-store' });
      const parsed = await parseJsonResponse<{
        configured?: boolean;
        voices?: CustomClonedVoice[];
      }>(res, 'Checking custom voices');

      if (!parsed.ok || !parsed.data) {
        if (parsed.data && typeof parsed.data.configured === 'boolean') {
          setElevenLabsConfigured(parsed.data.configured);
        }
        setCustomVoicesError(
          parsed.errorMessage || 'Could not load custom voices from the server.',
        );
        return;
      }

      setElevenLabsConfigured(Boolean(parsed.data.configured));
      const list: CustomClonedVoice[] = parsed.data.voices || [];
      setCustomVoices(list);
      setSelectedCustomVoiceId((prev) => {
        if (prev && list.some((v) => v.voiceId === prev)) return prev;
        return list[0]?.voiceId || '';
      });
    } catch (err) {
      setCustomVoicesError(
        err instanceof Error
          ? `Could not reach backend API (/api/custom-voices): ${err.message}`
          : 'Could not reach backend API (/api/custom-voices).',
      );
    } finally {
      setIsLoadingCustomVoices(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      try {
        const statusRes = await fetch('/api/status', { cache: 'no-store' });
        const parsed = await parseJsonResponse<{
          geminiConfigured?: boolean;
          elevenLabsConfigured?: boolean;
        }>(statusRes, 'Checking API status');
        if (parsed.ok && parsed.data && active) {
          setGeminiConfigured(Boolean(parsed.data.geminiConfigured));
          setElevenLabsConfigured(Boolean(parsed.data.elevenLabsConfigured));
          if (parsed.data.elevenLabsConfigured) {
            refreshCustomVoices();
          }
        }
      } catch {
        // Keep defaults; API endpoints will surface exact errors on action
      }

      try {
        const [savedRecs, savedSamples] = await Promise.all([
          listRecordings(),
          listVoiceSamples(),
        ]);
        if (active) {
          setRecordings(savedRecs);
          setLocalSamples(savedSamples);
          if (savedRecs.length > 0) {
            setActiveRecording(savedRecs[0]);
          }
        }
      } catch {
        // IndexedDB unavailable in restricted mode
      }
    }

    bootstrap();
    return () => {
      active = false;
    };
  }, [refreshCustomVoices]);

  const handleUpdatePreferences = (next: StudioPreferences) => {
    setPreferences(next);
    setLanguage(next.defaultLanguage);
    setGeminiModel(next.defaultGeminiModel);
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  const handleApplyTemplate = (template: NarrationTemplate) => {
    setMode('gemini');
    setText(template.sampleText);
    setLanguage(template.language);
    setGeminiVoice(template.voiceId);
    setGeminiModel(template.model);
    setSpeakingStyle(template.style);
    setSpeakingPace(template.pace);
    setCustomInstruction(template.customInstruction);
    setStudioError(null);
    setSection('studio');
  };

  const handleCancelGeneration = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsGenerating(false);
    setProgress(null);
  };

  const handleGenerateSpeech = async () => {
    setStudioError(null);

    const trimmed = text.trim();
    if (!trimmed) {
      setStudioError({
        code: 'EMPTY_TEXT',
        message: 'Please enter or paste text in the editor before generating audio.',
        retryable: false,
      });
      return;
    }

    const chunks = splitTextIntoChunks(trimmed, preferences.chunkTargetChars);
    if (chunks.length === 0) {
      setStudioError({
        code: 'EMPTY_TEXT',
        message: 'No speakable text found. Please enter your narration script.',
        retryable: false,
      });
      return;
    }

    if (mode === 'custom' && !selectedCustomVoiceId) {
      setStudioError({
        code: 'NO_CUSTOM_VOICE',
        message: 'Please create and select a custom voice in My Custom Voices first.',
        retryable: false,
      });
      return;
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsGenerating(true);
    setProgress({ phase: 'generating', currentChunk: 1, totalChunks: chunks.length });

    try {
      const resolvedLanguage: ResolvedLanguage =
        language === 'auto' ? detectLanguageFromText(trimmed) : language;

      const generatedAudioChunks: Array<{
        audioBase64: string;
        followsParagraphBreak: boolean;
      }> = [];

      for (let i = 0; i < chunks.length; i++) {
        if (controller.signal.aborted) return;

        setProgress({
          phase: 'generating',
          currentChunk: i + 1,
          totalChunks: chunks.length,
        });

        const chunk = chunks[i];
        const endpoint =
          mode === 'gemini' ? '/api/tts/generate-chunk' : '/api/custom-voices/generate-chunk';

        const payload =
          mode === 'gemini'
            ? {
                text: chunk.text,
                model: geminiModel,
                voiceName: geminiVoice,
                language: resolvedLanguage,
                style: speakingStyle,
                pace: speakingPace,
                customInstruction,
              }
            : {
                voiceId: selectedCustomVoiceId,
                text: chunk.text,
                stability: customVoiceSettings.stability,
                similarityBoost: customVoiceSettings.similarityBoost,
                style: customVoiceSettings.style,
                speed: customVoiceSettings.speed,
              };

        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });

        const parsed = await parseJsonResponse<{
          audioBase64?: string;
        }>(response, `Generating section ${i + 1} of ${chunks.length}`);

        if (!parsed.ok || !parsed.data) {
          setStudioError({
            code: parsed.errorCode || `HTTP_${response.status}`,
            message:
              parsed.errorMessage ||
              `Generation failed on section ${i + 1} of ${chunks.length}. Please retry.`,
            retryable: parsed.retryable ?? response.status >= 500,
          });
          return;
        }

        if (!parsed.data.audioBase64) {
          setStudioError({
            code: 'EMPTY_AUDIO',
            message: `Section ${i + 1} returned empty audio from the server. Please retry.`,
            retryable: true,
          });
          return;
        }

        generatedAudioChunks.push({
          audioBase64: parsed.data.audioBase64,
          followsParagraphBreak: chunk.followsParagraphBreak,
        });
      }

      if (controller.signal.aborted) return;

      // Combine sections in exact sequence & encode high-quality MP3
      setProgress({
        phase: 'encoding',
        currentChunk: chunks.length,
        totalChunks: chunks.length,
      });

      // Allow UI to paint encoding status before synchronous MP3 encode
      await new Promise((r) => window.setTimeout(r, 40));

      const stitched =
        mode === 'gemini'
          ? stitchGeminiWavChunksToMp3(generatedAudioChunks)
          : await stitchMp3Chunks(generatedAudioChunks);

      const voiceDisplayName =
        mode === 'gemini'
          ? GEMINI_PREBUILT_VOICES.find((v) => v.id === geminiVoice)?.name || geminiVoice
          : customVoices.find((v) => v.voiceId === selectedCustomVoiceId)?.name || 'Custom Voice';

      const firstLine = trimmed
        .split('\n')
        .map((l) => l.trim())
        .find(Boolean) || trimmed;
      const title = firstLine.length > 72 ? `${firstLine.slice(0, 72)}…` : firstLine;

      const filename = generateMeaningfulMp3Filename({
        text: trimmed,
        voiceName: voiceDisplayName,
        language: resolvedLanguage,
      });

      const record: StoredRecording = {
        id: `rec-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title,
        filename,
        text: trimmed,
        language: resolvedLanguage,
        mode,
        voiceId: mode === 'gemini' ? geminiVoice : selectedCustomVoiceId,
        voiceName: voiceDisplayName,
        model: mode === 'gemini' ? geminiModel : 'eleven_multilingual_v2',
        style: mode === 'gemini' ? speakingStyle : 'custom-clone',
        pace: mode === 'gemini' ? speakingPace : `${customVoiceSettings.speed.toFixed(2)}x`,
        customInstruction: mode === 'gemini' ? customInstruction : '',
        durationSeconds: stitched.durationSeconds,
        byteSize: stitched.byteSize,
        chunkCount: chunks.length,
        mimeType: 'audio/mpeg',
        audioBlob: stitched.mp3Blob,
        waveformPeaks: stitched.waveformPeaks,
        createdAt: Date.now(),
      };

      try {
        await saveRecording(record);
      } catch {
        // Still allow listening & downloading even if browser blocks IndexedDB
      }

      setRecordings((prev) => [record, ...prev]);
      setActiveRecording(record);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return;
      }
      setStudioError({
        code: 'NETWORK_ERROR',
        message:
          err instanceof Error
            ? err.message
            : 'Network interruption during voice generation. Please check your connection and retry.',
        retryable: true,
      });
    } finally {
      abortControllerRef.current = null;
      setIsGenerating(false);
      setProgress(null);
    }
  };

  const handlePlayRecording = (rec: StoredRecording) => {
    setActiveRecording(rec);
    setSection('player');
  };

  const handleDownloadRecording = (rec: StoredRecording) => {
    triggerBlobDownload(rec.audioBlob, rec.filename);
  };

  const handleDeleteRecording = async (id: string) => {
    await deleteRecording(id);
    setRecordings((prev) => prev.filter((r) => r.id !== id));
    setActiveRecording((prev) => (prev?.id === id ? null : prev));
  };

  const handleClearAllHistory = async () => {
    await clearAllRecordings();
    setRecordings([]);
    setActiveRecording(null);
  };

  const handleSaveLocalSample = async (sample: StoredVoiceSample) => {
    await saveVoiceSample(sample);
    setLocalSamples((prev) => [sample, ...prev]);
  };

  const handleDeleteLocalSample = async (id: string) => {
    await deleteVoiceSample(id);
    setLocalSamples((prev) => prev.filter((s) => s.id !== id));
  };

  const handleClearAllSamples = async () => {
    await clearAllVoiceSamples();
    setLocalSamples([]);
  };

  const totalLocalBytes = useMemo(
    () =>
      recordings.reduce((sum, r) => sum + r.byteSize, 0) +
      localSamples.reduce((sum, s) => sum + s.byteSize, 0),
    [recordings, localSamples],
  );

  const currentNavMeta = NAV_ITEMS.find((item) => item.id === section) ?? NAV_ITEMS[0];

  const navigateTo = (target: StudioSection) => {
    setSection(target);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  return (
    <div className="min-h-dvh bg-[#070B14] text-[#F4F1EA] flex flex-col lg:flex-row">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[264px] lg:shrink-0 border-r border-[#1A253D] bg-[#090E1A] sticky top-0 h-dvh">
        <div className="px-6 py-6 border-b border-[#1A253D]">
          <button
            type="button"
            onClick={() => navigateTo('home')}
            className="text-left group cursor-pointer"
          >
            <span className="block font-display-studio text-2xl font-semibold tracking-tight text-[#F4F1EA] group-hover:text-[#E5C458] transition-colors">
              Ashfaq AI
            </span>
            <span className="block text-xs tracking-wide text-[#D4AF37] mt-0.5">
              Voice Studio
            </span>
          </button>
        </div>

        <nav aria-label="Studio sections" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`w-full flex items-center justify-between gap-3 min-h-[44px] px-3.5 rounded-xl text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#D4AF37]/14 text-[#E5C458] border border-[#D4AF37]/30'
                    : 'text-[#9BA8BF] hover:text-[#F4F1EA] hover:bg-[#10182B] border border-transparent'
                }`}
              >
                <span className="flex items-center gap-3 truncate">
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#D4AF37]' : 'text-[#7E8DA8]'}`} />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'history' && recordings.length > 0 && (
                  <span className="text-xs font-mono text-[#8D9BB5] tabular-nums">
                    {recordings.length}
                  </span>
                )}
                {item.id === 'custom-voices' && customVoices.length > 0 && (
                  <span className="text-xs font-mono text-[#8D9BB5] tabular-nums">
                    {customVoices.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#1A253D] text-xs text-[#7E8DA8]">
          <p className="font-medium text-[#CBD5E1]">Personal Studio</p>
          <p className="mt-0.5">Private local storage · MP3 export</p>
        </div>
      </aside>

      {/* Mobile Compact Top Header (<= 52px for 15% sticky cap) */}
      <header className="lg:hidden sticky top-0 z-30 h-[52px] px-4 border-b border-[#1A253D] bg-[#070B14]/95 backdrop-blur-md flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigateTo('home')}
          className="font-display-studio text-xl font-semibold text-[#F4F1EA] whitespace-nowrap shrink-0 cursor-pointer"
        >
          Ashfaq AI <span className="text-[#D4AF37]">Studio</span>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs text-[#9BA8BF] truncate max-w-[120px]">
            {currentNavMeta.shortLabel}
          </span>
          <button
            type="button"
            aria-label="Open studio navigation menu"
            onClick={() => setMobileMenuOpen(true)}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-[#1E2B45] bg-[#0D1526] text-[#F4F1EA] cursor-pointer"
          >
            <Menu className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Desktop Contextual Top Bar */}
        <header className="hidden lg:flex items-center justify-between gap-8 px-8 h-[64px] border-b border-[#1A253D] bg-[#070B14]/90 backdrop-blur-md sticky top-0 z-20">
          <div className="text-sm text-[#9BA8BF] whitespace-nowrap">
            <span>Ashfaq AI Voice Studio</span>
            <span className="mx-2 text-[#475569]" aria-hidden="true">
              /
            </span>
            <span className="text-[#F4F1EA] font-medium">{currentNavMeta.label}</span>
          </div>

          <button
            type="button"
            onClick={() => navigateTo('studio')}
            className="min-h-[40px] px-4 rounded-xl bg-[#D4AF37] text-[#070B14] text-xs font-semibold hover:bg-[#E5C458] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            New Voiceover
          </button>
        </header>

        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-24 lg:pb-10">
          {section === 'home' && (
            <HomeDashboard
              recordings={recordings}
              geminiConfigured={geminiConfigured}
              elevenLabsConfigured={elevenLabsConfigured}
              customVoiceCount={customVoices.length}
              onNavigate={navigateTo}
              onApplyTemplate={handleApplyTemplate}
              onPlayRecording={handlePlayRecording}
              onDownloadRecording={handleDownloadRecording}
            />
          )}

          {section === 'studio' && (
            <TextToSpeechStudio
              text={text}
              mode={mode}
              language={language}
              geminiModel={geminiModel}
              geminiVoice={geminiVoice}
              speakingStyle={speakingStyle}
              speakingPace={speakingPace}
              customInstruction={customInstruction}
              customVoices={customVoices}
              selectedCustomVoiceId={selectedCustomVoiceId}
              useNastaliqForUrdu={preferences.useNastaliqForUrdu}
              chunkTargetChars={preferences.chunkTargetChars}
              geminiConfigured={geminiConfigured}
              elevenLabsConfigured={elevenLabsConfigured}
              isGenerating={isGenerating}
              progress={progress}
              error={studioError}
              activeRecording={activeRecording}
              onChangeText={setText}
              onChangeMode={setMode}
              onChangeLanguage={setLanguage}
              onChangeGeminiVoice={setGeminiVoice}
              onChangeCustomVoiceId={setSelectedCustomVoiceId}
              onChangeStyle={setSpeakingStyle}
              onChangePace={setSpeakingPace}
              onChangeCustomInstruction={setCustomInstruction}
              onGenerate={handleGenerateSpeech}
              onCancelGeneration={handleCancelGeneration}
              onDismissError={() => setStudioError(null)}
              onOpenVoiceSettings={() => navigateTo('voice-settings')}
              onOpenCustomVoices={() => navigateTo('custom-voices')}
              onOpenFullPlayer={() => navigateTo('player')}
            />
          )}

          {section === 'voices' && (
            <VoiceSelectionView
              selectedMode={mode}
              selectedGeminiVoice={geminiVoice}
              selectedCustomVoiceId={selectedCustomVoiceId}
              customVoices={customVoices}
              elevenLabsConfigured={elevenLabsConfigured}
              onSelectGeminiVoice={(voiceId) => {
                setMode('gemini');
                setGeminiVoice(voiceId);
              }}
              onSelectCustomVoice={(voiceId) => {
                setMode('custom');
                setSelectedCustomVoiceId(voiceId);
              }}
              onGoToCustomVoices={() => navigateTo('custom-voices')}
              onGoToStudio={() => navigateTo('studio')}
            />
          )}

          {section === 'custom-voices' && (
            <CustomVoicesView
              elevenLabsConfigured={elevenLabsConfigured}
              customVoices={customVoices}
              customVoiceSettings={customVoiceSettings}
              isLoadingVoices={isLoadingCustomVoices}
              voicesError={customVoicesError}
              localSamples={localSamples}
              selectedCustomVoiceId={selectedCustomVoiceId}
              onRefreshCustomVoices={refreshCustomVoices}
              onSaveLocalSample={handleSaveLocalSample}
              onDeleteLocalSample={handleDeleteLocalSample}
              onUseCustomVoiceInStudio={(voiceId) => {
                setMode('custom');
                setSelectedCustomVoiceId(voiceId);
                navigateTo('studio');
              }}
            />
          )}

          {section === 'voice-settings' && (
            <VoiceSettingsView
              mode={mode}
              geminiModel={geminiModel}
              geminiVoice={geminiVoice}
              language={language}
              speakingStyle={speakingStyle}
              speakingPace={speakingPace}
              customInstruction={customInstruction}
              customVoiceSettings={customVoiceSettings}
              onChangeMode={setMode}
              onChangeGeminiModel={setGeminiModel}
              onChangeGeminiVoice={setGeminiVoice}
              onChangeLanguage={setLanguage}
              onChangeStyle={setSpeakingStyle}
              onChangePace={setSpeakingPace}
              onChangeCustomInstruction={setCustomInstruction}
              onChangeCustomVoiceSettings={setCustomVoiceSettings}
              onGoToStudio={() => navigateTo('studio')}
            />
          )}

          {section === 'player' && (
            <div className="space-y-6 max-w-4xl pb-8">
              <div>
                <h1 className="font-display-studio text-3xl sm:text-4xl font-semibold text-[#F4F1EA]">
                  Audio Player
                </h1>
                <p className="mt-1 text-sm text-[#9BA8BF]">
                  Audition your generated voiceover with full timeline controls before downloading
                  as MP3.
                </p>
              </div>
              <StudioAudioPlayer
                recording={activeRecording}
                useNastaliqForUrdu={preferences.useNastaliqForUrdu}
                onGoToStudio={() => navigateTo('studio')}
              />
            </div>
          )}

          {section === 'history' && (
            <HistoryView
              recordings={recordings}
              activeRecordingId={activeRecording?.id ?? null}
              useNastaliqForUrdu={preferences.useNastaliqForUrdu}
              onPlayRecording={handlePlayRecording}
              onDownloadRecording={handleDownloadRecording}
              onDeleteRecording={handleDeleteRecording}
              onClearAll={handleClearAllHistory}
              onGoToStudio={() => navigateTo('studio')}
            />
          )}

          {section === 'settings' && (
            <SettingsView
              preferences={preferences}
              onUpdatePreferences={handleUpdatePreferences}
              geminiConfigured={geminiConfigured}
              elevenLabsConfigured={elevenLabsConfigured}
              recordingsCount={recordings.length}
              samplesCount={localSamples.length}
              totalBytes={totalLocalBytes}
              onClearAllHistory={handleClearAllHistory}
              onClearAllSamples={handleClearAllSamples}
            />
          )}
        </main>
      </div>

      {/* Mobile Fixed Bottom Thumb-Zone Navigation Bar (60px height) */}
      <nav
        aria-label="Primary mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 border-t border-[#1A253D] bg-[#070B14]/95 backdrop-blur-md pb-safe"
      >
        <div className="grid grid-cols-5 h-[58px] items-center">
          {(
            [
              { id: 'home', label: 'Home', icon: Home },
              { id: 'studio', label: 'Create', icon: AudioWaveform },
              { id: 'voices', label: 'Voices', icon: Users },
              { id: 'history', label: 'History', icon: History },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = section === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => navigateTo(tab.id)}
                className={`flex flex-col items-center justify-center h-full gap-1 cursor-pointer ${
                  active ? 'text-[#D4AF37]' : 'text-[#8D9BB5]'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium tracking-tight">{tab.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className={`flex flex-col items-center justify-center h-full gap-1 cursor-pointer ${
              ['custom-voices', 'voice-settings', 'player', 'settings'].includes(section)
                ? 'text-[#D4AF37]'
                : 'text-[#8D9BB5]'
            }`}
          >
            <MoreHorizontal className="w-5 h-5" />
            <span className="text-[10px] font-medium tracking-tight">More</span>
          </button>
        </div>
      </nav>

      {/* Mobile Slide-Up Navigation Sheet for All 8 Sections */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end bg-black/70 backdrop-blur-sm">
          <div
            className="flex-1"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="rounded-t-3xl border-t border-[#1E2B45] bg-[#0B1120] p-5 pb-8 space-y-4">
            <div className="w-10 h-1 rounded-full bg-[#2A3B5E] mx-auto" />
            <div className="flex items-center justify-between">
              <p className="font-display-studio text-xl font-semibold text-[#F4F1EA]">
                Ashfaq AI Voice Studio
              </p>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-[#1E2B45] text-[#CBD5E1] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTo(item.id)}
                    className={`flex items-center gap-2.5 min-h-[48px] px-3.5 rounded-xl border text-left text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#E5C458]'
                        : 'border-[#1E2B45] bg-[#070B14] text-[#CBD5E1]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0 text-[#D4AF37]" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
