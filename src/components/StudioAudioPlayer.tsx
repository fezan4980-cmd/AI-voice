import { useEffect, useRef, useState } from 'react';
import {
  Download,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Square,
  Volume2,
  VolumeX,
  AudioWaveform,
  FileAudio,
} from 'lucide-react';
import type { StoredRecording } from '../lib/audioDb';
import { formatAudioTime, formatFileSize, triggerBlobDownload } from '../lib/audioEncoder';

interface StudioAudioPlayerProps {
  recording: StoredRecording | null;
  compact?: boolean;
  useNastaliqForUrdu?: boolean;
  onGoToStudio?: () => void;
}

export function StudioAudioPlayer({
  recording,
  compact = false,
  useNastaliqForUrdu = true,
  onGoToStudio,
}: StudioAudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [customFilename, setCustomFilename] = useState('');
  const [downloadError, setDownloadError] = useState<string | null>(null);

  useEffect(() => {
    if (!recording) {
      setObjectUrl(null);
      setIsPlaying(false);
      setHasStarted(false);
      setCurrentTime(0);
      setDuration(0);
      setCustomFilename('');
      return;
    }

    const url = URL.createObjectURL(recording.audioBlob);
    setObjectUrl(url);
    setIsPlaying(false);
    setHasStarted(false);
    setCurrentTime(0);
    setDuration(recording.durationSeconds || 0);
    setCustomFilename(recording.filename);
    setDownloadError(null);

    return () => {
      URL.revokeObjectURL(url);
    };
  }, [recording]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = muted ? 0 : volume;
  }, [volume, muted]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.playbackRate = playbackRate;
  }, [playbackRate, objectUrl]);

  const handlePlayPause = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    try {
      if (isPlaying) {
        audio.pause();
        setIsPlaying(false);
      } else {
        await audio.play();
        setIsPlaying(true);
        setHasStarted(true);
      }
    } catch {
      setIsPlaying(false);
    }
  };

  const handleStop = () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.pause();
    audio.currentTime = 0;
    setCurrentTime(0);
    setIsPlaying(false);
    setHasStarted(false);
  };

  const handleSeek = (nextTime: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    const clamped = Math.max(0, Math.min(duration || recording?.durationSeconds || 0, nextTime));
    audio.currentTime = clamped;
    setCurrentTime(clamped);
  };

  const handleSkip = (deltaSeconds: number) => {
    handleSeek(currentTime + deltaSeconds);
  };

  const handleDownload = () => {
    if (!recording) return;
    try {
      setDownloadError(null);
      const name = customFilename.trim() || recording.filename;
      triggerBlobDownload(recording.audioBlob, name);
    } catch {
      setDownloadError('Could not download the MP3 file. Please try again.');
    }
  };

  if (!recording) {
    return (
      <div className="rounded-2xl border border-[#1E2B45] bg-[#0D1526] p-8 sm:p-12 text-center flex flex-col items-center justify-center min-h-[320px]">
        <div className="w-14 h-14 rounded-2xl bg-[#162138] flex items-center justify-center text-[#D4AF37] mb-4">
          <AudioWaveform className="w-7 h-7" />
        </div>
        <h2 className="text-lg font-semibold text-[#F4F1EA]">No Audio Loaded Yet</h2>
        <p className="mt-2 text-sm text-[#9BA8BF] max-w-md">
          Generate a narration in Text to Speech or pick a previous recording from Download History
          to inspect, play, and export as MP3 here.
        </p>
        {onGoToStudio && (
          <button
            type="button"
            onClick={onGoToStudio}
            className="mt-5 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#D4AF37] text-[#070B14] text-sm font-semibold hover:bg-[#E5C458] transition-colors cursor-pointer"
          >
            Go to Text to Speech
          </button>
        )}
      </div>
    );
  }

  const effectiveDuration = duration > 0 ? duration : recording.durationSeconds || 1;
  const progressRatio = Math.max(0, Math.min(1, currentTime / effectiveDuration));
  const peaks =
    recording.waveformPeaks && recording.waveformPeaks.length > 0
      ? recording.waveformPeaks
      : Array(64).fill(0.35);
  const isRtl = recording.language === 'ur' || recording.language === 'ar';

  return (
    <div className="rounded-2xl border border-[#1E2B45] bg-[#0D1526] overflow-hidden">
      {objectUrl && (
        <audio
          ref={audioRef}
          src={objectUrl}
          preload="metadata"
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) setDuration(d);
          }}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          onEnded={() => {
            setIsPlaying(false);
            setCurrentTime(effectiveDuration);
          }}
        />
      )}

      {/* Header bar */}
      <div className="p-5 sm:p-6 border-b border-[#1A253D] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2 text-xs text-[#D4AF37]">
            <FileAudio className="w-3.5 h-3.5 shrink-0" />
            <span>
              {recording.mode === 'custom' ? 'Custom Cloned Voice' : 'Gemini TTS'} ·{' '}
              {recording.voiceName} · MP3 Audio
            </span>
          </div>
          <h3
            dir={isRtl ? 'rtl' : 'ltr'}
            className={`text-lg font-semibold text-[#F4F1EA] truncate ${
              recording.language === 'ur' && useNastaliqForUrdu
                ? 'font-urdu-nastaliq text-xl leading-normal'
                : ''
            }`}
          >
            {recording.title}
          </h3>
          <p className="text-xs text-[#8D9BB5] tabular-nums">
            {recording.language.toUpperCase()} · {recording.style} · {formatAudioTime(effectiveDuration)} ·{' '}
            {formatFileSize(recording.byteSize)} · {recording.chunkCount}{' '}
            {recording.chunkCount === 1 ? 'section' : 'sections'}
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownload}
          className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl bg-[#D4AF37] text-[#070B14] text-sm font-semibold hover:bg-[#E5C458] active:scale-[0.99] transition-all cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          <span>Download MP3</span>
        </button>
      </div>

      {downloadError && (
        <div className="mx-5 mt-4 rounded-xl border border-red-900/60 bg-red-950/40 px-4 py-2.5 text-xs text-red-200">
          {downloadError}
        </div>
      )}

      {/* Interactive Waveform + Timeline */}
      <div className="p-5 sm:p-6 space-y-5">
        <div
          role="slider"
          tabIndex={0}
          aria-label="Audio playback progress"
          aria-valuemin={0}
          aria-valuemax={Math.round(effectiveDuration)}
          aria-valuenow={Math.round(currentTime)}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            handleSeek(ratio * effectiveDuration);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') handleSkip(5);
            if (e.key === 'ArrowLeft') handleSkip(-5);
            if (e.key === ' ') {
              e.preventDefault();
              handlePlayPause();
            }
          }}
          className="relative h-20 rounded-xl bg-[#070B14] border border-[#1A253D] px-3 py-3 flex items-center gap-[3px] cursor-pointer select-none"
        >
          {peaks.map((peak, idx) => {
            const barRatio = idx / peaks.length;
            const played = barRatio <= progressRatio;
            const heightPercent = Math.max(14, Math.round(peak * 100));
            return (
              <div
                key={idx}
                className="flex-1 h-full flex items-center justify-center"
              >
                <div
                  style={{ height: `${heightPercent}%` }}
                  className={`w-full rounded-full transition-colors duration-100 ${
                    played ? 'bg-[#D4AF37]' : 'bg-[#253554]'
                  }`}
                />
              </div>
            );
          })}
        </div>

        {/* Scrubber & Time Readout */}
        <div className="space-y-2">
          <input
            type="range"
            aria-label="Seek audio position"
            min={0}
            max={effectiveDuration}
            step={0.05}
            value={Math.min(currentTime, effectiveDuration)}
            onChange={(e) => handleSeek(Number(e.target.value))}
            className="studio-slider w-full"
          />
          <div className="flex items-center justify-between text-xs font-mono text-[#9BA8BF] tabular-nums">
            <span>{formatAudioTime(currentTime)}</span>
            <span>{formatAudioTime(effectiveDuration)}</span>
          </div>
        </div>

        {/* Transport & Volume Controls */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-1">
          <div className="flex items-center justify-center md:justify-start gap-2">
            <button
              type="button"
              onClick={() => handleSkip(-5)}
              aria-label="Rewind 5 seconds"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[#1E2B45] bg-[#0B1120] text-[#CBD5E1] hover:border-[#D4AF37]/60 hover:text-[#E5C458] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handlePlayPause}
              className="inline-flex items-center justify-center gap-2 min-h-[46px] px-6 rounded-xl bg-[#D4AF37] text-[#070B14] font-semibold text-sm hover:bg-[#E5C458] transition-colors cursor-pointer whitespace-nowrap"
            >
              {isPlaying ? (
                <>
                  <Pause className="w-4 h-4 fill-current" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  <span>{hasStarted && currentTime > 0 && currentTime < effectiveDuration ? 'Resume' : 'Play'}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleStop}
              aria-label="Stop playback"
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 rounded-xl border border-[#1E2B45] bg-[#0B1120] text-[#CBD5E1] text-xs font-medium hover:border-[#D4AF37]/60 hover:text-[#E5C458] transition-colors cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Stop</span>
            </button>

            <button
              type="button"
              onClick={() => handleSkip(5)}
              aria-label="Forward 5 seconds"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[#1E2B45] bg-[#0B1120] text-[#CBD5E1] hover:border-[#D4AF37]/60 hover:text-[#E5C458] transition-colors cursor-pointer"
            >
              <RotateCw className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-center md:justify-end gap-4">
            {/* Monitor Speed */}
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-[#8D9BB5]">Monitor:</span>
              {[0.9, 1, 1.15, 1.25].map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => setPlaybackRate(rate)}
                  className={`min-h-[34px] px-2.5 rounded-lg text-xs font-mono tabular-nums transition-colors cursor-pointer ${
                    playbackRate === rate
                      ? 'bg-[#D4AF37]/20 text-[#E5C458] border border-[#D4AF37]/40'
                      : 'text-[#8D9BB5] hover:text-[#F4F1EA] border border-transparent'
                  }`}
                >
                  {rate}×
                </button>
              ))}
            </div>

            {/* Volume */}
            <div className="flex items-center gap-2 min-w-[130px]">
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#CBD5E1] hover:text-[#D4AF37] cursor-pointer"
              >
                {muted || volume === 0 ? (
                  <VolumeX className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
              <input
                type="range"
                aria-label="Volume"
                min={0}
                max={1}
                step={0.02}
                value={muted ? 0 : volume}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setVolume(v);
                  if (v > 0 && muted) setMuted(false);
                }}
                className="studio-slider w-24"
              />
            </div>
          </div>
        </div>

        {/* Extended Filename & Script Preview when in Full Audio Player mode */}
        {!compact && (
          <div className="pt-5 border-t border-[#1A253D] space-y-5">
            <div className="space-y-2">
              <label htmlFor="export-filename" className="block text-xs font-medium text-[#9BA8BF]">
                MP3 Export Filename
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="export-filename"
                  type="text"
                  value={customFilename}
                  onChange={(e) => setCustomFilename(e.target.value)}
                  className="flex-1 min-h-[44px] rounded-xl border border-[#1E2B45] bg-[#070B14] px-3.5 text-sm font-mono text-[#F4F1EA]"
                />
                <button
                  type="button"
                  onClick={handleDownload}
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl border border-[#D4AF37]/50 text-[#E5C458] text-xs font-semibold hover:bg-[#D4AF37] hover:text-[#070B14] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Download className="w-4 h-4" />
                  <span>Save MP3</span>
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-[#9BA8BF]">Narration Script</p>
              <div
                dir={isRtl ? 'rtl' : 'ltr'}
                className={`rounded-xl border border-[#1A253D] bg-[#070B14] p-4 max-h-64 overflow-y-auto whitespace-pre-wrap text-[#DCE2EE] ${
                  recording.language === 'ur' && useNastaliqForUrdu
                    ? 'font-urdu-nastaliq text-lg'
                    : recording.language === 'ar'
                      ? 'font-arabic-naskh text-lg'
                      : recording.language === 'hi'
                        ? 'font-hindi-devanagari text-base'
                        : 'text-sm leading-relaxed'
                }`}
              >
                {recording.text}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
