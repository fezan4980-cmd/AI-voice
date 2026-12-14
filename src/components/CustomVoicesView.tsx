import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Check,
  CheckCircle2,
  Edit3,
  Info,
  Loader2,
  Mic,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  Square,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import type { CustomClonedVoice, CustomVoiceSettings } from '../shared/studioConfig';
import type { StoredVoiceSample } from '../lib/audioDb';
import {
  base64ToUint8Array,
  compressAudioSampleIfNeeded,
  formatAudioTime,
  formatFileSize,
} from '../lib/audioEncoder';
import { parseJsonResponse } from '../lib/apiClient';

interface ElevenLabsDiagnosticResult {
  secretConfigured: boolean;
  connected: boolean;
  httpStatus: number;
  runtime: 'vercel' | 'node';
  vercelEnv: string | null;
  providerError: string | null;
  subscription: {
    tier: string | null;
    status: string | null;
    canUseInstantVoiceCloning: boolean | null;
    voiceSlotsUsed: number | null;
    voiceLimit: number | null;
    characterCount: number | null;
    characterLimit: number | null;
  } | null;
  voicesSummary: {
    totalVoices: number;
    customVoiceCount: number;
    categories: Record<string, number>;
  } | null;
  checkedAt: string;
}

interface CustomVoicesViewProps {
  elevenLabsConfigured: boolean;
  customVoices: CustomClonedVoice[];
  customVoiceSettings: CustomVoiceSettings;
  isLoadingVoices: boolean;
  voicesError: string | null;
  localSamples: StoredVoiceSample[];
  selectedCustomVoiceId: string;
  onRefreshCustomVoices: () => Promise<void>;
  onSaveLocalSample: (sample: StoredVoiceSample) => Promise<void>;
  onDeleteLocalSample: (id: string) => Promise<void>;
  onUseCustomVoiceInStudio: (voiceId: string) => void;
}

export function CustomVoicesView({
  elevenLabsConfigured,
  customVoices,
  customVoiceSettings,
  isLoadingVoices,
  voicesError,
  localSamples,
  selectedCustomVoiceId,
  onRefreshCustomVoices,
  onSaveLocalSample,
  onDeleteLocalSample,
  onUseCustomVoiceInStudio,
}: CustomVoicesViewProps) {
  // Microphone recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [micLevel, setMicLevel] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);

  // Sample playback state
  const [playingSampleId, setPlayingSampleId] = useState<string | null>(null);
  const sampleAudioRef = useRef<HTMLAudioElement | null>(null);
  const sampleUrlRef = useRef<string | null>(null);

  // Selected samples for cloning
  const [selectedSampleIds, setSelectedSampleIds] = useState<string[]>([]);
  const [voiceName, setVoiceName] = useState('');
  const [voiceDescription, setVoiceDescription] = useState('');
  const [removeBackgroundNoise, setRemoveBackgroundNoise] = useState(true);
  const [consentConfirmed, setConsentConfirmed] = useState(false);
  const [isCloning, setIsCloning] = useState(false);
  const [cloneError, setCloneError] = useState<string | null>(null);
  const [cloneSuccess, setCloneSuccess] = useState<string | null>(null);

  // Saved voices management
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyVoiceId, setBusyVoiceId] = useState<string | null>(null);
  const [testingVoiceId, setTestingVoiceId] = useState<string | null>(null);
  const [playingTestId, setPlayingTestId] = useState<string | null>(null);
  const [manageError, setManageError] = useState<string | null>(null);

  // Secure backend ElevenLabs diagnostic state
  const [isTestingConnection, setIsTestingConnection] = useState(false);
  const [diagnosticResult, setDiagnosticResult] = useState<ElevenLabsDiagnosticResult | null>(null);
  const [diagnosticError, setDiagnosticError] = useState<string | null>(null);

  // Recording refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const recStartRef = useRef<number>(0);

  // Keep newly added samples selected automatically
  useEffect(() => {
    setSelectedSampleIds((prev) => {
      const validIds = new Set(localSamples.map((s) => s.id));
      const kept = prev.filter((id) => validIds.has(id));
      if (kept.length === 0 && localSamples.length > 0) {
        return localSamples.slice(0, 5).map((s) => s.id);
      }
      return kept;
    });
  }, [localSamples]);

  useEffect(() => {
    return () => {
      stopSamplePlayback();
      cleanupRecordingHardware();
    };
  }, []);

  const cleanupRecordingHardware = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    setMicLevel(0);
  };

  const stopSamplePlayback = () => {
    if (sampleAudioRef.current) {
      sampleAudioRef.current.pause();
      sampleAudioRef.current.currentTime = 0;
      sampleAudioRef.current = null;
    }
    if (sampleUrlRef.current) {
      URL.revokeObjectURL(sampleUrlRef.current);
      sampleUrlRef.current = null;
    }
    setPlayingSampleId(null);
    setPlayingTestId(null);
  };

  const startMicrophoneRecording = async () => {
    setMicError(null);
    stopSamplePlayback();

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMicError('Microphone recording is not supported in this browser. You can upload an audio file instead.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: false,
        },
      });
      mediaStreamRef.current = stream;

      const preferredTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
      ];
      const supportedMime =
        preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || '';

      const recorder = supportedMime
        ? new MediaRecorder(stream, { mimeType: supportedMime })
        : new MediaRecorder(stream);

      recordedChunksRef.current = [];
      mediaRecorderRef.current = recorder;

      // Setup live mic meter
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      analyserRef.current = analyser;

      const freqData = new Uint8Array(analyser.frequencyBinCount);
      const updateLevel = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteTimeDomainData(freqData);
        let maxDev = 0;
        for (let i = 0; i < freqData.length; i++) {
          const dev = Math.abs(freqData[i] - 128) / 128;
          if (dev > maxDev) maxDev = dev;
        }
        setMicLevel(Math.min(1, maxDev * 2.4));
        rafRef.current = requestAnimationFrame(updateLevel);
      };
      updateLevel();

      recorder.ondataavailable = (evt) => {
        if (evt.data && evt.data.size > 0) {
          recordedChunksRef.current.push(evt.data);
        }
      };

      recorder.onstop = async () => {
        const elapsed = Math.max(1, Math.round((Date.now() - recStartRef.current) / 1000));
        const finalMime = recorder.mimeType || 'audio/webm';
        const ext = finalMime.includes('mp4')
          ? 'm4a'
          : finalMime.includes('ogg')
            ? 'ogg'
            : 'webm';
        const blob = new Blob(recordedChunksRef.current, { type: finalMime });
        cleanupRecordingHardware();
        setIsRecording(false);
        setRecordingSeconds(0);

        if (blob.size < 1024) {
          setMicError('Recording was too short. Please record at least 30 seconds of clear speech.');
          return;
        }

        const sample: StoredVoiceSample = {
          id: `sample-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: `Mic Recording ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.${ext}`,
          mimeType: finalMime,
          durationSeconds: elapsed,
          byteSize: blob.size,
          source: 'microphone',
          audioBlob: blob,
          createdAt: Date.now(),
        };

        await onSaveLocalSample(sample);
        setSelectedSampleIds((prev) => Array.from(new Set([sample.id, ...prev])).slice(0, 5));
      };

      recStartRef.current = Date.now();
      setRecordingSeconds(0);
      setIsRecording(true);
      recorder.start(250);

      timerRef.current = window.setInterval(() => {
        setRecordingSeconds(Math.floor((Date.now() - recStartRef.current) / 1000));
      }, 250);
    } catch (err) {
      cleanupRecordingHardware();
      setIsRecording(false);
      setMicError(
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Microphone access was denied. Allow microphone permission in your browser settings or upload an existing audio recording.'
          : 'Could not start microphone recording. Check that a microphone is connected.',
      );
    }
  };

  const stopMicrophoneRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const handleFileUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setMicError(null);

    for (const file of Array.from(files).slice(0, 5)) {
      if (file.size > 10 * 1024 * 1024) {
        setMicError(`"${file.name}" exceeds the 10 MB per-sample limit.`);
        continue;
      }

      const durationSeconds = await readAudioDuration(file);
      const sample: StoredVoiceSample = {
        id: `sample-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: file.name,
        mimeType: file.type || 'audio/mpeg',
        durationSeconds,
        byteSize: file.size,
        source: 'upload',
        audioBlob: file,
        createdAt: Date.now(),
      };
      await onSaveLocalSample(sample);
      setSelectedSampleIds((prev) => Array.from(new Set([sample.id, ...prev])).slice(0, 5));
    }
  };

  const handlePlayLocalSample = async (sample: StoredVoiceSample) => {
    if (playingSampleId === sample.id) {
      stopSamplePlayback();
      return;
    }
    stopSamplePlayback();

    const url = URL.createObjectURL(sample.audioBlob);
    sampleUrlRef.current = url;
    const audio = new Audio(url);
    sampleAudioRef.current = audio;
    setPlayingSampleId(sample.id);
    audio.onended = () => stopSamplePlayback();
    audio.onerror = () => {
      stopSamplePlayback();
      setMicError('Could not play this audio sample.');
    };
    await audio.play();
  };

  const toggleSampleSelection = (id: string) => {
    setSelectedSampleIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= 5) return prev;
      return [...prev, id];
    });
  };

  const totalSelectedDuration = localSamples
    .filter((s) => selectedSampleIds.includes(s.id))
    .reduce((sum, s) => sum + s.durationSeconds, 0);

  const handleTestApiConnection = async () => {
    setIsTestingConnection(true);
    setDiagnosticError(null);
    try {
      const res = await fetch('/api/custom-voices/diagnostics', { cache: 'no-store' });
      const parsed = await parseJsonResponse<ElevenLabsDiagnosticResult>(
        res,
        'ElevenLabs connection test',
      );
      if (!parsed.ok || !parsed.data) {
        setDiagnosticResult(null);
        setDiagnosticError(parsed.errorMessage || 'Connection diagnostic failed.');
        return;
      }
      setDiagnosticResult(parsed.data);
      if (parsed.data.connected) {
        await onRefreshCustomVoices();
      }
    } catch (err) {
      setDiagnosticResult(null);
      setDiagnosticError(
        err instanceof Error
          ? `Could not reach backend diagnostic route: ${err.message}`
          : 'Could not reach backend diagnostic route.',
      );
    } finally {
      setIsTestingConnection(false);
    }
  };

  const handleCreateCustomVoice = async () => {
    setCloneError(null);
    setCloneSuccess(null);

    if (!elevenLabsConfigured) {
      setCloneError(
        'Real voice cloning requires ELEVENLABS_API_KEY configured on the server (AI Studio Settings > Secrets or Vercel Environment Variables). Your local recordings remain safely saved in your browser.',
      );
      return;
    }

    if (!consentConfirmed) {
      setCloneError('Please confirm voice ownership or explicit speaker authorization first.');
      return;
    }

    if (voiceName.trim().length < 2) {
      setCloneError('Please enter a name for your custom voice (at least 2 characters).');
      return;
    }

    const chosenSamples = localSamples.filter((s) => selectedSampleIds.includes(s.id));
    if (chosenSamples.length === 0) {
      setCloneError('Select at least one recorded or uploaded voice sample.');
      return;
    }

    setIsCloning(true);
    try {
      const formData = new FormData();
      formData.append('name', voiceName.trim());
      formData.append('description', voiceDescription.trim() || 'Personal voice clone');
      formData.append('consentConfirmed', 'true');
      formData.append('removeBackgroundNoise', removeBackgroundNoise ? 'true' : 'false');

      let totalUploadBytes = 0;
      for (const sample of chosenSamples) {
        // Optimize large uncompressed WAV samples to MP3 so uploads stay well below Vercel's 4.5 MB limit
        const prepared = await compressAudioSampleIfNeeded(sample.audioBlob, sample.name);
        totalUploadBytes += prepared.blob.size;
        formData.append('files', prepared.blob, prepared.filename);
      }

      if (totalUploadBytes > 4_300_000) {
        throw new Error(
          `Selected audio samples total ${formatFileSize(totalUploadBytes)}, which may exceed Vercel's 4.5 MB serverless upload limit. Select 1–2 shorter clips (30–90 seconds) and try again.`,
        );
      }

      const res = await fetch('/api/custom-voices/clone', {
        method: 'POST',
        body: formData,
      });

      const parsed = await parseJsonResponse<{
        voice?: { voiceId: string; name: string };
      }>(res, 'Creating custom voice clone');

      if (!parsed.ok || !parsed.data?.voice) {
        throw new Error(parsed.errorMessage || 'Could not create custom voice.');
      }

      setCloneSuccess(
        `Custom voice "${parsed.data.voice.name}" created (ID: ${parsed.data.voice.voiceId}) and ready to use in Text to Speech.`,
      );
      setVoiceName('');
      setVoiceDescription('');
      setConsentConfirmed(false);
      await onRefreshCustomVoices();
    } catch (err) {
      setCloneError(
        err instanceof Error ? err.message : 'Unexpected error while creating custom voice.',
      );
    } finally {
      setIsCloning(false);
    }
  };

  const handleTestSavedVoice = async (voice: CustomClonedVoice) => {
    setManageError(null);
    if (playingTestId === voice.voiceId) {
      stopSamplePlayback();
      return;
    }
    stopSamplePlayback();

    setTestingVoiceId(voice.voiceId);
    try {
      const res = await fetch('/api/custom-voices/generate-chunk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          voiceId: voice.voiceId,
          text: 'السلام علیکم۔ This is a live voice test inside Ashfaq AI Voice Studio.',
          stability: customVoiceSettings.stability,
          similarityBoost: customVoiceSettings.similarityBoost,
          style: customVoiceSettings.style,
          speed: customVoiceSettings.speed,
        }),
      });
      const parsed = await parseJsonResponse<{ audioBase64?: string }>(
        res,
        'Testing custom voice',
      );
      if (!parsed.ok || !parsed.data?.audioBase64) {
        throw new Error(parsed.errorMessage || 'Voice test failed.');
      }

      const bytes = base64ToUint8Array(parsed.data.audioBase64);
      const blob = new Blob([new Uint8Array(bytes)], { type: 'audio/mpeg' });
      const url = URL.createObjectURL(blob);
      sampleUrlRef.current = url;
      const audio = new Audio(url);
      sampleAudioRef.current = audio;
      setPlayingTestId(voice.voiceId);
      audio.onended = () => stopSamplePlayback();
      await audio.play();
    } catch (err) {
      setManageError(err instanceof Error ? err.message : 'Could not test custom voice.');
    } finally {
      setTestingVoiceId(null);
    }
  };

  const handleRenameVoice = async (voiceId: string) => {
    if (renameDraft.trim().length < 2) {
      setManageError('Voice name must be at least 2 characters.');
      return;
    }
    setManageError(null);
    setBusyVoiceId(voiceId);
    try {
      const res = await fetch(`/api/custom-voices/${encodeURIComponent(voiceId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: renameDraft.trim() }),
      });
      const parsed = await parseJsonResponse(res, 'Renaming custom voice');
      if (!parsed.ok) {
        throw new Error(parsed.errorMessage || 'Could not rename voice.');
      }
      setRenamingId(null);
      setRenameDraft('');
      await onRefreshCustomVoices();
    } catch (err) {
      setManageError(err instanceof Error ? err.message : 'Failed to rename voice.');
    } finally {
      setBusyVoiceId(null);
    }
  };

  const handleDeleteVoice = async (voiceId: string) => {
    setManageError(null);
    setBusyVoiceId(voiceId);
    try {
      const res = await fetch(`/api/custom-voices/${encodeURIComponent(voiceId)}`, {
        method: 'DELETE',
      });
      const parsed = await parseJsonResponse(res, 'Deleting custom voice');
      if (!parsed.ok) {
        throw new Error(parsed.errorMessage || 'Could not delete voice.');
      }
      setConfirmDeleteId(null);
      await onRefreshCustomVoices();
    } catch (err) {
      setManageError(err instanceof Error ? err.message : 'Failed to delete voice.');
    } finally {
      setBusyVoiceId(null);
    }
  };

  return (
    <div className="space-y-8 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display-studio text-3xl sm:text-4xl font-semibold text-[#F4F1EA]">
            My Custom Voices
          </h1>
          <p className="mt-1 text-sm text-[#9BA8BF]">
            Record or upload your own voice recordings to create a reusable personal voice clone,
            kept separate from standard Gemini TTS mode.
          </p>
        </div>

        <button
          type="button"
          onClick={onRefreshCustomVoices}
          disabled={isLoadingVoices}
          className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl border border-[#1E2B45] bg-[#0D1526] text-xs font-medium text-[#F4F1EA] hover:border-[#D4AF37]/60 hover:text-[#E5C458] transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoadingVoices ? 'animate-spin text-[#D4AF37]' : ''}`} />
          <span>Sync Saved Voices</span>
        </button>
      </div>

      {/* Honest Provider Architecture, Pricing, Audio Quality & Limitations Briefing */}
      <section className="rounded-2xl border border-[#1E2B45] bg-[#0D1526] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Info className="w-5 h-5 text-[#D4AF37] shrink-0" />
            <h2 className="text-base font-semibold text-[#F4F1EA]">
              Real Voice Cloning Provider &amp; Requirements
            </h2>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <span
              className={`text-xs font-medium ${
                elevenLabsConfigured ? 'text-emerald-300' : 'text-amber-300'
              }`}
            >
              {elevenLabsConfigured
                ? 'ElevenLabs API Connected'
                : 'ELEVENLABS_API_KEY Not Configured'}
            </span>
            <button
              type="button"
              onClick={handleTestApiConnection}
              disabled={isTestingConnection}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-lg border border-[#243454] bg-[#070B14] text-xs font-medium text-[#F4F1EA] hover:border-[#D4AF37]/60 hover:text-[#E5C458] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
            >
              {isTestingConnection ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D4AF37]" />
              ) : (
                <Activity className="w-3.5 h-3.5 text-[#D4AF37]" />
              )}
              <span>Test API Connection</span>
            </button>
          </div>
        </div>

        {diagnosticError && (
          <div className="rounded-xl border border-red-900/60 bg-red-950/40 px-4 py-3 text-xs text-red-200 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-400 mt-0.5" />
            <span>{diagnosticError}</span>
          </div>
        )}

        {diagnosticResult && (
          <div className="rounded-xl border border-[#243454] bg-[#070B14] p-4 space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-[#F4F1EA]">
                Live ElevenLabs Diagnostic ·{' '}
                <span className={diagnosticResult.connected ? 'text-emerald-300' : 'text-red-300'}>
                  {diagnosticResult.connected ? 'Connected' : 'Not Connected'}
                </span>
              </span>
              <span className="font-mono text-[#8D9BB5] tabular-nums">
                HTTP {diagnosticResult.httpStatus || '—'} · Secret:{' '}
                {diagnosticResult.secretConfigured ? 'Configured' : 'Missing'} · Runtime:{' '}
                {diagnosticResult.runtime}
                {diagnosticResult.vercelEnv ? ` (${diagnosticResult.vercelEnv})` : ''}
              </span>
            </div>

            {diagnosticResult.subscription && (
              <p className="text-[#9BA8BF] tabular-nums">
                Plan: <span className="text-[#F4F1EA]">{diagnosticResult.subscription.tier || 'unknown'}</span>{' '}
                · Instant Voice Cloning:{' '}
                <span
                  className={
                    diagnosticResult.subscription.canUseInstantVoiceCloning
                      ? 'text-emerald-300'
                      : 'text-amber-300'
                  }
                >
                  {diagnosticResult.subscription.canUseInstantVoiceCloning === true
                    ? 'Enabled'
                    : diagnosticResult.subscription.canUseInstantVoiceCloning === false
                      ? 'Requires paid Starter+ plan'
                      : 'Unknown'}
                </span>
                {diagnosticResult.subscription.characterLimit !== null && (
                  <>
                    {' '}
                    · Quota:{' '}
                    <span className="font-mono text-[#F4F1EA]">
                      {(diagnosticResult.subscription.characterCount ?? 0).toLocaleString()} /{' '}
                      {diagnosticResult.subscription.characterLimit.toLocaleString()} chars
                    </span>
                  </>
                )}
              </p>
            )}

            {diagnosticResult.voicesSummary && (
              <p className="text-[#9BA8BF] tabular-nums">
                Voices accessible: {diagnosticResult.voicesSummary.totalVoices} total ·{' '}
                {diagnosticResult.voicesSummary.customVoiceCount} saved custom/workspace voices
              </p>
            )}

            {diagnosticResult.providerError && (
              <p className="text-amber-200 leading-relaxed">{diagnosticResult.providerError}</p>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-[#9BA8BF] leading-relaxed">
          <div className="rounded-xl bg-[#070B14] border border-[#1A253D] p-4 space-y-1.5">
            <p className="font-semibold text-[#F4F1EA]">Why a Separate Provider?</p>
            <p>
              Google Gemini 3.8 TTS provides official prebuilt voices and style direction, but does
              not support creating reusable voice clones from uploaded audio. This studio integrates
              the real <span className="text-[#F4F1EA]">ElevenLabs Instant Voice Cloning API</span>{' '}
              (<span className="font-mono">eleven_multilingual_v2</span>) as a separate mode without
              ever simulating voice cloning.
            </p>
          </div>

          <div className="rounded-xl bg-[#070B14] border border-[#1A253D] p-4 space-y-1.5">
            <p className="font-semibold text-[#F4F1EA]">Recording Quality &amp; Duration</p>
            <p>
              Provide at least <span className="text-[#F4F1EA]">30 seconds</span> of clean speech
              (1–2 minutes recommended). Record in a quiet room, single speaker only, no background
              music or echo. Supported formats: WAV, MP3, M4A, WebM, OGG, FLAC (large WAV clips are
              auto-compressed to MP3 for fast Vercel uploads).
            </p>
          </div>

          <div className="rounded-xl bg-[#070B14] border border-[#1A253D] p-4 space-y-1.5">
            <p className="font-semibold text-[#F4F1EA]">Pricing &amp; Setup</p>
            <p>
              ElevenLabs requires a paid plan (Starter plan from ~$5/month) to create Instant Voice
              Clones via API. Set <span className="font-mono text-[#E5C458]">ELEVENLABS_API_KEY</span>{' '}
              in both AI Studio <span className="text-[#F4F1EA]">Settings &gt; Secrets</span> and
              your <span className="text-[#F4F1EA]">Vercel Environment Variables</span> (Production
              &amp; Preview, then redeploy).
            </p>
          </div>
        </div>
      </section>

      {/* Main Two-Column Creation & Saved Voices Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Create New Voice (Record + Upload + Consent + Clone) */}
        <section className="xl:col-span-7 rounded-2xl border border-[#1E2B45] bg-[#0D1526] p-5 sm:p-6 space-y-6">
          <div className="flex items-center gap-2.5">
            <Plus className="w-5 h-5 text-[#D4AF37]" />
            <h2 className="text-lg font-semibold text-[#F4F1EA]">Create New Custom Voice</h2>
          </div>

          {/* Step 1: Record or Upload Voice Samples */}
          <div className="space-y-4">
            <p className="text-xs font-semibold text-[#D4AF37]">
              Step 1 · Record with Microphone or Upload Audio Files
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Microphone Recorder Card */}
              <div className="rounded-xl border border-[#1E2B45] bg-[#070B14] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#F4F1EA]">Direct Microphone</span>
                  <span className="text-xs font-mono text-[#D4AF37] tabular-nums">
                    {isRecording ? formatAudioTime(recordingSeconds) : 'Ready'}
                  </span>
                </div>

                {/* Live Audio Input Level Bar */}
                <div className="h-2.5 rounded-full bg-[#162138] overflow-hidden">
                  <div
                    style={{ width: `${Math.round(micLevel * 100)}%` }}
                    className={`h-full transition-all duration-75 ${
                      isRecording ? 'bg-[#D4AF37]' : 'bg-transparent'
                    }`}
                  />
                </div>

                {!isRecording ? (
                  <button
                    type="button"
                    onClick={startMicrophoneRecording}
                    className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl bg-[#D4AF37] text-[#070B14] text-xs font-semibold hover:bg-[#E5C458] transition-colors cursor-pointer"
                  >
                    <Mic className="w-4 h-4" />
                    <span>Start Recording</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopMicrophoneRecording}
                    className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl bg-red-600 text-white text-xs font-semibold hover:bg-red-500 transition-colors cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>Stop &amp; Save Recording</span>
                  </button>
                )}
              </div>

              {/* Upload Audio Card */}
              <div className="rounded-xl border border-[#1E2B45] bg-[#070B14] p-4 flex flex-col justify-between gap-3">
                <div>
                  <span className="text-xs font-semibold text-[#F4F1EA]">Upload Recordings</span>
                  <p className="text-[11px] text-[#8D9BB5] mt-1">
                    MP3, WAV, M4A, WebM, OGG, or FLAC · Max 10 MB per file
                  </p>
                </div>

                <label className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl border border-[#2A3B5E] bg-[#0D1526] text-xs font-semibold text-[#F4F1EA] hover:border-[#D4AF37]/60 hover:text-[#E5C458] transition-colors cursor-pointer">
                  <Upload className="w-4 h-4 text-[#D4AF37]" />
                  <span>Choose Audio Files</span>
                  <input
                    type="file"
                    accept="audio/*,.mp3,.wav,.m4a,.webm,.ogg,.flac"
                    multiple
                    onChange={(e) => {
                      handleFileUpload(e.target.files);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {micError && (
              <div className="rounded-xl border border-red-900/60 bg-red-950/40 px-4 py-3 text-xs text-red-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-400 mt-0.5" />
                <span>{micError}</span>
              </div>
            )}

            {/* Local Samples List */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#9BA8BF]">
                  Local Voice Samples ({localSamples.length}) — stored privately in browser
                </span>
                {selectedSampleIds.length > 0 && (
                  <span
                    className={`font-mono tabular-nums ${
                      totalSelectedDuration >= 30 ? 'text-emerald-300' : 'text-amber-300'
                    }`}
                  >
                    Selected: {formatAudioTime(totalSelectedDuration)}{' '}
                    {totalSelectedDuration < 30 ? '(30s+ recommended)' : '(Ready)'}
                  </span>
                )}
              </div>

              {localSamples.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#243454] bg-[#070B14] p-5 text-center text-xs text-[#7E8DA8]">
                  No voice samples recorded or uploaded yet. Record a 30–90 second natural speaking
                  clip above or upload clean voice audio.
                </div>
              ) : (
                <div className="rounded-xl border border-[#1A253D] bg-[#070B14] divide-y divide-[#1A253D]">
                  {localSamples.map((sample) => {
                    const checked = selectedSampleIds.includes(sample.id);
                    const playing = playingSampleId === sample.id;
                    return (
                      <div
                        key={sample.id}
                        className="px-3.5 py-3 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSampleSelection(sample.id)}
                            aria-label={`Include ${sample.name} in voice clone`}
                            className="h-4 w-4 accent-[#D4AF37] rounded cursor-pointer shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-[#F4F1EA] truncate">
                              {sample.name}
                            </p>
                            <p className="text-[11px] text-[#7E8DA8] font-mono tabular-nums">
                              {formatAudioTime(sample.durationSeconds)} ·{' '}
                              {formatFileSize(sample.byteSize)} ·{' '}
                              {sample.source === 'microphone' ? 'Mic' : 'Uploaded'}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handlePlayLocalSample(sample)}
                            aria-label={playing ? `Stop ${sample.name}` : `Play ${sample.name}`}
                            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg bg-[#162138] text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#070B14] transition-colors cursor-pointer"
                          >
                            {playing ? (
                              <Square className="w-3.5 h-3.5 fill-current" />
                            ) : (
                              <Play className="w-3.5 h-3.5 fill-current" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              if (playingSampleId === sample.id) stopSamplePlayback();
                              await onDeleteLocalSample(sample.id);
                            }}
                            aria-label={`Delete ${sample.name}`}
                            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-[#1E2B45] text-[#9BA8BF] hover:border-red-900/60 hover:text-red-300 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Step 2: Name, Consent & Create */}
          <div className="space-y-4 pt-4 border-t border-[#1A253D]">
            <p className="text-xs font-semibold text-[#D4AF37]">
              Step 2 · Name Your Voice &amp; Confirm Ownership Consent
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="custom-voice-name" className="block text-xs font-medium text-[#9BA8BF]">
                  Custom Voice Name
                </label>
                <input
                  id="custom-voice-name"
                  type="text"
                  maxLength={80}
                  value={voiceName}
                  onChange={(e) => setVoiceName(e.target.value)}
                  placeholder="e.g., Ashfaq Documentary Voice"
                  className="w-full min-h-[44px] rounded-xl border border-[#1E2B45] bg-[#070B14] px-3.5 text-sm text-[#F4F1EA] placeholder:text-[#5B6B87]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="custom-voice-desc" className="block text-xs font-medium text-[#9BA8BF]">
                  Notes (Optional)
                </label>
                <input
                  id="custom-voice-desc"
                  type="text"
                  maxLength={200}
                  value={voiceDescription}
                  onChange={(e) => setVoiceDescription(e.target.value)}
                  placeholder="e.g., Warm studio narration voice"
                  className="w-full min-h-[44px] rounded-xl border border-[#1E2B45] bg-[#070B14] px-3.5 text-sm text-[#F4F1EA] placeholder:text-[#5B6B87]"
                />
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-xs text-[#CBD5E1] cursor-pointer">
              <input
                type="checkbox"
                checked={removeBackgroundNoise}
                onChange={(e) => setRemoveBackgroundNoise(e.target.checked)}
                className="h-4 w-4 accent-[#D4AF37] rounded cursor-pointer"
              />
              <span>Enable provider background noise reduction on uploaded samples</span>
            </label>

            {/* Mandatory Explicit Consent */}
            <label className="flex items-start gap-3 rounded-xl border border-[#243454] bg-[#070B14] p-4 cursor-pointer">
              <input
                type="checkbox"
                checked={consentConfirmed}
                onChange={(e) => setConsentConfirmed(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#D4AF37] rounded cursor-pointer shrink-0"
              />
              <div className="space-y-1 text-xs">
                <span className="font-semibold text-[#F4F1EA] flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>Explicit Voice Ownership &amp; Consent Confirmation</span>
                </span>
                <p className="text-[#9BA8BF] leading-relaxed">
                  I confirm that the selected voice recording is my own voice, or that I hold
                  explicit permission from the speaker to create a reusable personal voice clone
                  strictly for lawful, personal audio generation.
                </p>
              </div>
            </label>

            {cloneError && (
              <div className="rounded-xl border border-red-900/60 bg-red-950/40 px-4 py-3 text-xs text-red-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-400 mt-0.5" />
                <span>{cloneError}</span>
              </div>
            )}

            {cloneSuccess && (
              <div className="rounded-xl border border-emerald-800/60 bg-emerald-950/40 px-4 py-3 text-xs text-emerald-200 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400 mt-0.5" />
                <span>{cloneSuccess}</span>
              </div>
            )}

            <button
              type="button"
              disabled={isCloning || !elevenLabsConfigured || !consentConfirmed || selectedSampleIds.length === 0 || voiceName.trim().length < 2}
              onClick={handleCreateCustomVoice}
              className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-xl bg-[#D4AF37] text-[#070B14] text-sm font-semibold hover:bg-[#E5C458] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              {isCloning ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Creating Custom Voice Clone...</span>
                </>
              ) : elevenLabsConfigured ? (
                <span>Create Reusable Custom Voice</span>
              ) : (
                <span>Add ELEVENLABS_API_KEY in Settings &gt; Secrets to Clone</span>
              )}
            </button>
          </div>
        </section>

        {/* Right: My Saved Custom Voices Management */}
        <section className="xl:col-span-5 rounded-2xl border border-[#1E2B45] bg-[#0D1526] p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-[#F4F1EA]">My Saved Voices</h2>
              <p className="text-xs text-[#9BA8BF] mt-0.5">
                Test, rename, delete, or select your cloned voices for narration.
              </p>
            </div>
            <span className="text-xs font-mono text-[#D4AF37] tabular-nums">
              {customVoices.length}
            </span>
          </div>

          {(voicesError || manageError) && (
            <div className="rounded-xl border border-red-900/60 bg-red-950/40 px-4 py-3 text-xs text-red-200 flex items-start justify-between gap-2">
              <span>{manageError || voicesError}</span>
              <button
                type="button"
                onClick={() => setManageError(null)}
                className="text-red-300 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {isLoadingVoices ? (
            <div className="py-12 flex flex-col items-center justify-center text-xs text-[#9BA8BF] gap-2">
              <Loader2 className="w-5 h-5 animate-spin text-[#D4AF37]" />
              <span>Loading your saved custom voices...</span>
            </div>
          ) : customVoices.length === 0 ? (
            <div className="rounded-xl border border-[#1A253D] bg-[#070B14] p-6 text-center space-y-2">
              <Volume2 className="w-6 h-6 text-[#D4AF37] mx-auto" />
              <p className="text-sm font-medium text-[#F4F1EA]">No Saved Custom Voices</p>
              <p className="text-xs text-[#8D9BB5] leading-relaxed">
                {elevenLabsConfigured
                  ? 'Create your first personal voice using the recorder or file uploader on the left.'
                  : 'Once ELEVENLABS_API_KEY is added in AI Studio Settings > Secrets, your cloned voices will appear here automatically.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {customVoices.map((voice) => {
                const isSelected = selectedCustomVoiceId === voice.voiceId;
                const isRenaming = renamingId === voice.voiceId;
                const isConfirmDelete = confirmDeleteId === voice.voiceId;
                const isBusy = busyVoiceId === voice.voiceId;
                const isTesting = testingVoiceId === voice.voiceId;
                const isPlaying = playingTestId === voice.voiceId;

                return (
                  <div
                    key={voice.voiceId}
                    className={`rounded-xl border p-4 space-y-3 transition-colors ${
                      isSelected
                        ? 'border-[#D4AF37] bg-[#131E36]'
                        : 'border-[#1E2B45] bg-[#070B14]'
                    }`}
                  >
                    {isRenaming ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          maxLength={80}
                          className="flex-1 min-h-[38px] rounded-lg border border-[#D4AF37]/60 bg-[#0D1526] px-3 text-xs text-[#F4F1EA]"
                        />
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleRenameVoice(voice.voiceId)}
                          className="min-h-[38px] px-3 rounded-lg bg-[#D4AF37] text-[#070B14] text-xs font-semibold cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setRenamingId(null)}
                          className="min-h-[38px] px-2.5 rounded-lg border border-[#1E2B45] text-[#CBD5E1] text-xs cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-[#F4F1EA] truncate">
                            {voice.name}
                          </h3>
                          <p className="text-[11px] text-[#7E8DA8] mt-0.5 font-mono">
                            {voice.category || 'cloned'} · {voice.voiceId}
                          </p>
                          <p className="text-xs text-[#8D9BB5] mt-1 line-clamp-2">
                            {voice.description}
                          </p>
                        </div>
                        {isSelected && (
                          <span className="text-[11px] font-medium text-[#D4AF37] shrink-0">
                            Active
                          </span>
                        )}
                      </div>
                    )}

                    {isConfirmDelete ? (
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-red-900/60 bg-red-950/40 px-3 py-2 text-xs">
                        <span className="text-red-200">Delete permanently?</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDeleteVoice(voice.voiceId)}
                            className="min-h-[32px] px-2.5 rounded-md bg-red-600 text-white font-semibold cursor-pointer"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[32px] px-2 text-[#CBD5E1] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#1A253D]">
                        <button
                          type="button"
                          onClick={() => onUseCustomVoiceInStudio(voice.voiceId)}
                          className="flex-1 min-h-[38px] px-3 rounded-lg bg-[#D4AF37] text-[#070B14] text-xs font-semibold hover:bg-[#E5C458] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Use in Studio
                        </button>

                        <button
                          type="button"
                          disabled={isTesting}
                          onClick={() => handleTestSavedVoice(voice)}
                          className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg border border-[#1E2B45] bg-[#0D1526] text-xs font-medium text-[#F4F1EA] hover:border-[#D4AF37]/60 hover:text-[#E5C458] cursor-pointer whitespace-nowrap"
                        >
                          {isTesting ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D4AF37]" />
                          ) : isPlaying ? (
                            <Square className="w-3.5 h-3.5 fill-current text-[#D4AF37]" />
                          ) : (
                            <Play className="w-3.5 h-3.5 fill-current text-[#D4AF37]" />
                          )}
                          <span>{isPlaying ? 'Stop' : 'Test'}</span>
                        </button>

                        {voice.isEditable !== false && (
                          <>
                            <button
                              type="button"
                              aria-label={`Rename ${voice.name}`}
                              onClick={() => {
                                setRenamingId(voice.voiceId);
                                setRenameDraft(voice.name);
                                setConfirmDeleteId(null);
                              }}
                              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-[#1E2B45] bg-[#0D1526] text-[#CBD5E1] hover:border-[#D4AF37]/60 hover:text-[#E5C458] cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              aria-label={`Delete ${voice.name}`}
                              onClick={() => {
                                setConfirmDeleteId(voice.voiceId);
                                setRenamingId(null);
                              }}
                              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-[#1E2B45] bg-[#0D1526] text-[#9BA8BF] hover:border-red-900/60 hover:text-red-300 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function readAudioDuration(file: Blob): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      const d = Number.isFinite(audio.duration) ? Math.round(audio.duration) : 0;
      URL.revokeObjectURL(url);
      resolve(d);
    };
    audio.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(0);
    };
    audio.src = url;
  });
}
