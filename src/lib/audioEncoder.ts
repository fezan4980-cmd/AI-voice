import { Mp3Encoder } from '@breezystack/lamejs';

export interface ParsedWav {
  sampleRate: number;
  numChannels: number;
  bitsPerSample: number;
  pcmSamples: Int16Array;
}

export interface StitchedAudioResult {
  mp3Blob: Blob;
  durationSeconds: number;
  byteSize: number;
  waveformPeaks: number[];
}

export function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Parses a standard RIFF/WAV buffer returned by Gemini 3.8 TTS (24kHz, mono, 16-bit PCM).
 * Falls back safely to raw 24kHz 16-bit mono PCM if no RIFF header is present.
 */
export function parseWavBuffer(bytes: Uint8Array): ParsedWav {
  if (
    bytes.length >= 44 &&
    bytes[0] === 0x52 && // R
    bytes[1] === 0x49 && // I
    bytes[2] === 0x46 && // F
    bytes[3] === 0x46 && // F
    bytes[8] === 0x57 && // W
    bytes[9] === 0x41 && // A
    bytes[10] === 0x56 && // V
    bytes[11] === 0x45 // E
  ) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let offset = 12;
    let numChannels = 1;
    let sampleRate = 24000;
    let bitsPerSample = 16;
    let dataOffset = 44;
    let dataSize = bytes.length - 44;

    while (offset + 8 <= bytes.length) {
      const id =
        String.fromCharCode(bytes[offset]) +
        String.fromCharCode(bytes[offset + 1]) +
        String.fromCharCode(bytes[offset + 2]) +
        String.fromCharCode(bytes[offset + 3]);
      const chunkSize = view.getUint32(offset + 4, true);

      if (id === 'fmt ') {
        numChannels = view.getUint16(offset + 10, true) || 1;
        sampleRate = view.getUint32(offset + 12, true) || 24000;
        bitsPerSample = view.getUint16(offset + 22, true) || 16;
      } else if (id === 'data') {
        dataOffset = offset + 8;
        dataSize = Math.min(chunkSize, bytes.length - dataOffset);
        break;
      }

      offset += 8 + chunkSize + (chunkSize % 2);
    }

    const usableBytes = dataSize - (dataSize % 2);
    const sampleCount = usableBytes / 2;
    const pcmSamples = new Int16Array(sampleCount);
    for (let i = 0; i < sampleCount; i++) {
      pcmSamples[i] = view.getInt16(dataOffset + i * 2, true);
    }

    return { sampleRate, numChannels, bitsPerSample, pcmSamples };
  }

  // Fallback: treat as headerless 24kHz 16-bit LE mono PCM
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const sampleCount = Math.floor(bytes.length / 2);
  const pcmSamples = new Int16Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    pcmSamples[i] = view.getInt16(i * 2, true);
  }
  return {
    sampleRate: 24000,
    numChannels: 1,
    bitsPerSample: 16,
    pcmSamples,
  };
}

export function extractWaveformPeaks(samples: Int16Array, barCount = 72): number[] {
  if (samples.length === 0) return Array(barCount).fill(0.12);
  const peaks: number[] = [];
  const step = Math.max(1, Math.floor(samples.length / barCount));

  let maxPeak = 1;
  const rawPeaks: number[] = [];

  for (let i = 0; i < barCount; i++) {
    const start = i * step;
    const end = Math.min(samples.length, start + step);
    let peak = 0;
    for (let j = start; j < end; j += 4) {
      const abs = Math.abs(samples[j]);
      if (abs > peak) peak = abs;
    }
    rawPeaks.push(peak);
    if (peak > maxPeak) maxPeak = peak;
  }

  for (const p of rawPeaks) {
    const normalized = Math.max(0.08, Math.min(1, p / maxPeak));
    peaks.push(Number(normalized.toFixed(3)));
  }
  return peaks;
}

export function encodeInt16PcmToMp3(
  pcmSamples: Int16Array,
  sampleRate = 24000,
  numChannels = 1,
  kbps = 128,
): Blob {
  const encoder = new Mp3Encoder(numChannels, sampleRate, kbps);
  const mp3Chunks: BlobPart[] = [];
  const blockSize = 1152;

  if (numChannels === 1) {
    for (let i = 0; i < pcmSamples.length; i += blockSize) {
      const slice = pcmSamples.subarray(i, i + blockSize);
      const encoded = encoder.encodeBuffer(slice);
      if (encoded.length > 0) {
        mp3Chunks.push(new Uint8Array(encoded));
      }
    }
  } else {
    const frames = Math.floor(pcmSamples.length / 2);
    const left = new Int16Array(frames);
    const right = new Int16Array(frames);
    for (let i = 0; i < frames; i++) {
      left[i] = pcmSamples[i * 2];
      right[i] = pcmSamples[i * 2 + 1];
    }
    for (let i = 0; i < frames; i += blockSize) {
      const l = left.subarray(i, i + blockSize);
      const r = right.subarray(i, i + blockSize);
      const encoded = encoder.encodeBuffer(l, r);
      if (encoded.length > 0) {
        mp3Chunks.push(new Uint8Array(encoded));
      }
    }
  }

  const flushed = encoder.flush();
  if (flushed.length > 0) {
    mp3Chunks.push(new Uint8Array(flushed));
  }

  return new Blob(mp3Chunks, { type: 'audio/mpeg' });
}

/**
 * Stitches ordered Gemini WAV chunks in exact sequence with natural paragraph pauses,
 * then encodes the complete audio track to high-quality MP3 (128kbps).
 */
export function stitchGeminiWavChunksToMp3(
  chunks: Array<{ audioBase64: string; followsParagraphBreak: boolean }>,
): StitchedAudioResult {
  if (chunks.length === 0) {
    throw new Error('No audio chunks to combine.');
  }

  const parsed = chunks.map((chunk) => ({
    wav: parseWavBuffer(base64ToUint8Array(chunk.audioBase64)),
    followsParagraphBreak: chunk.followsParagraphBreak,
  }));

  const sampleRate = parsed[0].wav.sampleRate || 24000;
  const numChannels = parsed[0].wav.numChannels || 1;

  // Natural pauses: 350ms for paragraph break, 140ms for mid-paragraph continuation
  const paragraphSilenceSamples = Math.floor(sampleRate * 0.35) * numChannels;
  const sentenceSilenceSamples = Math.floor(sampleRate * 0.14) * numChannels;

  let totalSamples = 0;
  for (let i = 0; i < parsed.length; i++) {
    if (i > 0) {
      totalSamples += parsed[i].followsParagraphBreak
        ? paragraphSilenceSamples
        : sentenceSilenceSamples;
    }
    totalSamples += parsed[i].wav.pcmSamples.length;
  }

  const combined = new Int16Array(totalSamples);
  let cursor = 0;

  for (let i = 0; i < parsed.length; i++) {
    if (i > 0) {
      const pauseLen = parsed[i].followsParagraphBreak
        ? paragraphSilenceSamples
        : sentenceSilenceSamples;
      // Zero-filled Int16Array already represents silence
      cursor += pauseLen;
    }
    combined.set(parsed[i].wav.pcmSamples, cursor);
    cursor += parsed[i].wav.pcmSamples.length;
  }

  const mp3Blob = encodeInt16PcmToMp3(combined, sampleRate, numChannels, 128);
  const durationSeconds = combined.length / (sampleRate * numChannels);
  const waveformPeaks = extractWaveformPeaks(combined, 72);

  return {
    mp3Blob,
    durationSeconds,
    byteSize: mp3Blob.size,
    waveformPeaks,
  };
}

/**
 * Stitches ordered ElevenLabs MP3 chunks cleanly by decoding PCM via Web Audio API,
 * joining in order with natural paragraph pauses, and encoding to a unified MP3.
 */
export async function stitchMp3Chunks(
  chunks: Array<{ audioBase64: string; followsParagraphBreak: boolean }>,
): Promise<StitchedAudioResult> {
  if (chunks.length === 0) {
    throw new Error('No audio chunks to combine.');
  }

  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

  // Single chunk fast path: keep original crisp MP3 bytes, decode only for duration + waveform
  if (chunks.length === 1) {
    const rawBytes = base64ToUint8Array(chunks[0].audioBase64);
    const mp3Blob = new Blob([new Uint8Array(rawBytes)], { type: 'audio/mpeg' });
    try {
      const ctx = new AudioCtx();
      const decoded = await ctx.decodeAudioData(rawBytes.slice().buffer);
      await ctx.close();
      const ch0 = decoded.getChannelData(0);
      const int16 = float32ToInt16(ch0);
      return {
        mp3Blob,
        durationSeconds: decoded.duration,
        byteSize: mp3Blob.size,
        waveformPeaks: extractWaveformPeaks(int16, 72),
      };
    } catch {
      return {
        mp3Blob,
        durationSeconds: Math.max(1, Math.round(mp3Blob.size / 16000)),
        byteSize: mp3Blob.size,
        waveformPeaks: Array(72).fill(0.35),
      };
    }
  }

  // Multiple chunks: decode each, stitch in exact sequence, encode to unified MP3
  const ctx = new AudioCtx();
  try {
    const decodedBuffers: Array<{ buffer: AudioBuffer; followsParagraphBreak: boolean }> = [];
    for (const chunk of chunks) {
      const rawBytes = base64ToUint8Array(chunk.audioBase64);
      const decoded = await ctx.decodeAudioData(rawBytes.slice().buffer);
      decodedBuffers.push({
        buffer: decoded,
        followsParagraphBreak: chunk.followsParagraphBreak,
      });
    }

    const sampleRate = decodedBuffers[0].buffer.sampleRate || 44100;
    const paragraphPause = Math.floor(sampleRate * 0.35);
    const sentencePause = Math.floor(sampleRate * 0.14);

    let totalLen = 0;
    for (let i = 0; i < decodedBuffers.length; i++) {
      if (i > 0) {
        totalLen += decodedBuffers[i].followsParagraphBreak ? paragraphPause : sentencePause;
      }
      totalLen += decodedBuffers[i].buffer.length;
    }

    const combined = new Int16Array(totalLen);
    let cursor = 0;
    for (let i = 0; i < decodedBuffers.length; i++) {
      if (i > 0) {
        cursor += decodedBuffers[i].followsParagraphBreak ? paragraphPause : sentencePause;
      }
      const ch = decodedBuffers[i].buffer.getChannelData(0);
      const pcm = float32ToInt16(ch);
      combined.set(pcm, cursor);
      cursor += pcm.length;
    }

    const mp3Blob = encodeInt16PcmToMp3(combined, sampleRate, 1, 128);
    return {
      mp3Blob,
      durationSeconds: combined.length / sampleRate,
      byteSize: mp3Blob.size,
      waveformPeaks: extractWaveformPeaks(combined, 72),
    };
  } finally {
    await ctx.close();
  }
}

function float32ToInt16(input: Float32Array): Int16Array {
  const output = new Int16Array(input.length);
  for (let i = 0; i < input.length; i++) {
    const clamped = Math.max(-1, Math.min(1, input[i]));
    output[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  return output;
}

/**
 * Compresses large uncompressed audio samples (e.g., WAV > 2.2 MB) to clean
 * 128kbps mono MP3 in-browser so uploads reliably stay within Vercel's 4.5 MB
 * serverless function body limit while preserving vocal clarity for cloning.
 */
export async function compressAudioSampleIfNeeded(
  blob: Blob,
  filename: string,
  maxBytesBeforeCompress = 2_200_000,
): Promise<{ blob: Blob; filename: string }> {
  if (blob.size <= maxBytesBeforeCompress) {
    return { blob, filename };
  }

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    try {
      const arrayBuffer = await blob.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
      const mono = decoded.getChannelData(0);
      const pcm = float32ToInt16(mono);
      const mp3Blob = encodeInt16PcmToMp3(pcm, decoded.sampleRate || 44100, 1, 128);
      if (mp3Blob.size > 0 && mp3Blob.size < blob.size) {
        const baseName = filename.replace(/\.[^.]+$/, '') || 'voice-sample';
        return { blob: mp3Blob, filename: `${baseName}.mp3` };
      }
      return { blob, filename };
    } finally {
      await ctx.close();
    }
  } catch {
    return { blob, filename };
  }
}

export function generateMeaningfulMp3Filename(params: {
  text: string;
  voiceName: string;
  language: string;
  customTitle?: string;
}): string {
  const now = new Date();
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
    '-',
    String(now.getHours()).padStart(2, '0'),
    String(now.getMinutes()).padStart(2, '0'),
  ].join('');

  const rawTitle = (params.customTitle || params.text.slice(0, 42))
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s+/g, '-')
    .toLowerCase();

  // Keep ASCII slug clean for cross-platform Android & desktop file managers
  const asciiSlug = rawTitle.replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-').slice(0, 28);
  const voiceSlug = params.voiceName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const langSlug = params.language.toLowerCase();

  const core = asciiSlug ? `${asciiSlug}-${voiceSlug}` : `ashfaq-voice-${langSlug}-${voiceSlug}`;
  return `${core}-${stamp}.mp3`;
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const finalName = filename.toLowerCase().endsWith('.mp3') ? filename : `${filename}.mp3`;
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = finalName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
