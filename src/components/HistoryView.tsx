import { useMemo, useState } from 'react';
import { AudioWaveform, Download, Play, Search, Trash2 } from 'lucide-react';
import type { StoredRecording } from '../lib/audioDb';
import { formatAudioTime, formatFileSize } from '../lib/audioEncoder';

interface HistoryViewProps {
  recordings: StoredRecording[];
  activeRecordingId: string | null;
  useNastaliqForUrdu: boolean;
  onPlayRecording: (recording: StoredRecording) => void;
  onDownloadRecording: (recording: StoredRecording) => void;
  onDeleteRecording: (id: string) => Promise<void>;
  onClearAll: () => Promise<void>;
  onGoToStudio: () => void;
}

export function HistoryView({
  recordings,
  activeRecordingId,
  useNastaliqForUrdu,
  onPlayRecording,
  onDownloadRecording,
  onDeleteRecording,
  onClearAll,
  onGoToStudio,
}: HistoryViewProps) {
  const [search, setSearch] = useState('');
  const [langFilter, setLangFilter] = useState<'all' | 'ur' | 'hi' | 'en' | 'ar'>('all');
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return recordings.filter((rec) => {
      if (langFilter !== 'all' && rec.language !== langFilter) return false;
      if (!q) return true;
      return (
        rec.title.toLowerCase().includes(q) ||
        rec.text.toLowerCase().includes(q) ||
        rec.voiceName.toLowerCase().includes(q) ||
        rec.filename.toLowerCase().includes(q)
      );
    });
  }, [recordings, search, langFilter]);

  const totalBytes = useMemo(
    () => recordings.reduce((sum, r) => sum + r.byteSize, 0),
    [recordings],
  );

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display-studio text-3xl sm:text-4xl font-semibold text-[#F4F1EA]">
            Download History
          </h1>
          <p className="mt-1 text-sm text-[#9BA8BF] tabular-nums">
            {recordings.length} {recordings.length === 1 ? 'recording' : 'recordings'} saved
            locally in IndexedDB · {formatFileSize(totalBytes)} total
          </p>
        </div>

        {recordings.length > 0 && (
          <div className="flex items-center gap-2">
            {!confirmClearAll ? (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-xl border border-red-900/60 text-red-300 text-xs font-medium hover:bg-red-950/40 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear All History</span>
              </button>
            ) : (
              <div className="flex items-center gap-2 rounded-xl border border-red-900/70 bg-red-950/40 px-3 py-1.5 text-xs">
                <span className="text-red-200">Delete all?</span>
                <button
                  type="button"
                  onClick={async () => {
                    await onClearAll();
                    setConfirmClearAll(false);
                  }}
                  className="min-h-[34px] px-3 rounded-lg bg-red-600 text-white font-semibold hover:bg-red-500 cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="min-h-[34px] px-2.5 text-[#CBD5E1] hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Search & Filter */}
      {recordings.length > 0 && (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-xl border border-[#1E2B45] bg-[#0D1526] p-4">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#7E8DA8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search script, voice, or filename..."
              className="w-full min-h-[42px] pl-10 pr-3.5 rounded-lg border border-[#1E2B45] bg-[#070B14] text-sm text-[#F4F1EA] placeholder:text-[#63728F]"
            />
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#070B14] border border-[#1A253D] self-start">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'ur', label: 'Urdu' },
                { id: 'hi', label: 'Hindi' },
                { id: 'en', label: 'English' },
                { id: 'ar', label: 'Arabic' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setLangFilter(tab.id)}
                className={`min-h-[36px] px-3 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  langFilter === tab.id
                    ? 'bg-[#D4AF37] text-[#070B14] font-semibold'
                    : 'text-[#9BA8BF] hover:text-[#F4F1EA]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Recordings List */}
      {recordings.length === 0 ? (
        <div className="rounded-2xl border border-[#1E2B45] bg-[#0D1526] p-10 text-center flex flex-col items-center justify-center min-h-[300px]">
          <div className="w-14 h-14 rounded-2xl bg-[#162138] flex items-center justify-center text-[#D4AF37] mb-4">
            <AudioWaveform className="w-7 h-7" />
          </div>
          <h2 className="text-lg font-semibold text-[#F4F1EA]">Your Local Archive is Empty</h2>
          <p className="mt-2 text-sm text-[#9BA8BF] max-w-md">
            Every voiceover you generate is automatically saved privately in your browser so you
            can replay or re-download the MP3 anytime.
          </p>
          <button
            type="button"
            onClick={onGoToStudio}
            className="mt-5 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#D4AF37] text-[#070B14] text-sm font-semibold hover:bg-[#E5C458] transition-colors cursor-pointer"
          >
            Create First Voiceover
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-[#1E2B45] bg-[#0D1526] p-8 text-center">
          <p className="text-sm text-[#9BA8BF]">No recordings match your current search filter.</p>
        </div>
      ) : (
        <div className="rounded-xl border border-[#1E2B45] bg-[#0D1526] divide-y divide-[#1A253D]">
          {filtered.map((rec) => {
            const isActive = activeRecordingId === rec.id;
            const isRtl = rec.language === 'ur' || rec.language === 'ar';
            const dateStr = new Date(rec.createdAt).toLocaleString(undefined, {
              month: 'short',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            });

            return (
              <div
                key={rec.id}
                className={`p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                  isActive ? 'bg-[#121D34]' : 'hover:bg-[#10192D]/60'
                }`}
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs text-[#8D9BB5] tabular-nums flex-wrap">
                    <span className="text-[#D4AF37] font-medium">{rec.voiceName}</span>
                    <span>·</span>
                    <span>{rec.language.toUpperCase()}</span>
                    <span>·</span>
                    <span>{rec.mode === 'custom' ? 'Custom Voice' : 'Gemini TTS'}</span>
                    <span>·</span>
                    <span>{formatAudioTime(rec.durationSeconds)}</span>
                    <span>·</span>
                    <span>{formatFileSize(rec.byteSize)}</span>
                    <span>·</span>
                    <span>{dateStr}</span>
                  </div>

                  <p
                    dir={isRtl ? 'rtl' : 'ltr'}
                    className={`text-sm font-medium text-[#F4F1EA] line-clamp-2 ${
                      rec.language === 'ur' && useNastaliqForUrdu
                        ? 'font-urdu-nastaliq text-lg leading-loose'
                        : rec.language === 'ar'
                          ? 'font-arabic-naskh text-base'
                          : ''
                    }`}
                  >
                    {rec.title}
                  </p>

                  <p className="text-[11px] font-mono text-[#6E7E9C] truncate">{rec.filename}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onPlayRecording(rec)}
                    className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 rounded-lg bg-[#D4AF37] text-[#070B14] text-xs font-semibold hover:bg-[#E5C458] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>{isActive ? 'Playing' : 'Play'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onDownloadRecording(rec)}
                    aria-label={`Download ${rec.filename}`}
                    className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 rounded-lg border border-[#1E2B45] bg-[#070B14] text-xs font-medium text-[#F4F1EA] hover:border-[#D4AF37]/60 hover:text-[#E5C458] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>MP3</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteRecording(rec.id)}
                    aria-label={`Delete ${rec.title}`}
                    className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-lg border border-[#1E2B45] bg-[#070B14] text-[#9BA8BF] hover:border-red-900/60 hover:text-red-300 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
