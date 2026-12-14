import type {
  GenerationMode,
  ResolvedLanguage,
  SpeakingPaceId,
  SpeakingStyleId,
} from '../shared/studioConfig';

const DB_NAME = 'ashfaq-ai-voice-studio-db';
const DB_VERSION = 1;
const STORE_RECORDINGS = 'recordings';
const STORE_VOICE_SAMPLES = 'voiceSamples';

export interface StoredRecording {
  id: string;
  title: string;
  filename: string;
  text: string;
  language: ResolvedLanguage;
  mode: GenerationMode;
  voiceId: string;
  voiceName: string;
  model: string;
  style: SpeakingStyleId | string;
  pace: SpeakingPaceId | string;
  customInstruction: string;
  durationSeconds: number;
  byteSize: number;
  chunkCount: number;
  mimeType: string;
  audioBlob: Blob;
  waveformPeaks: number[];
  createdAt: number;
}

export interface StoredVoiceSample {
  id: string;
  name: string;
  mimeType: string;
  durationSeconds: number;
  byteSize: number;
  source: 'microphone' | 'upload';
  audioBlob: Blob;
  createdAt: number;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not supported in this browser.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_RECORDINGS)) {
        const store = db.createObjectStore(STORE_RECORDINGS, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_VOICE_SAMPLES)) {
        const store = db.createObjectStore(STORE_VOICE_SAMPLES, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Failed to open local studio database.'));
  });
}

export async function saveRecording(recording: StoredRecording): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_RECORDINGS, 'readwrite');
    tx.objectStore(STORE_RECORDINGS).put(recording);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Could not save recording locally.'));
  });
}

export async function listRecordings(): Promise<StoredRecording[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_RECORDINGS, 'readonly');
    const request = tx.objectStore(STORE_RECORDINGS).getAll();
    request.onsuccess = () => {
      const items = (request.result as StoredRecording[]) || [];
      items.sort((a, b) => b.createdAt - a.createdAt);
      resolve(items);
    };
    request.onerror = () =>
      reject(request.error ?? new Error('Could not load local audio history.'));
  });
}

export async function deleteRecording(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_RECORDINGS, 'readwrite');
    tx.objectStore(STORE_RECORDINGS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Could not delete recording.'));
  });
}

export async function clearAllRecordings(): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_RECORDINGS, 'readwrite');
    tx.objectStore(STORE_RECORDINGS).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Could not clear audio history.'));
  });
}

export async function saveVoiceSample(sample: StoredVoiceSample): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_VOICE_SAMPLES, 'readwrite');
    tx.objectStore(STORE_VOICE_SAMPLES).put(sample);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Could not save voice sample locally.'));
  });
}

export async function listVoiceSamples(): Promise<StoredVoiceSample[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_VOICE_SAMPLES, 'readonly');
    const request = tx.objectStore(STORE_VOICE_SAMPLES).getAll();
    request.onsuccess = () => {
      const items = (request.result as StoredVoiceSample[]) || [];
      items.sort((a, b) => b.createdAt - a.createdAt);
      resolve(items);
    };
    request.onerror = () =>
      reject(request.error ?? new Error('Could not load local voice samples.'));
  });
}

export async function deleteVoiceSample(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_VOICE_SAMPLES, 'readwrite');
    tx.objectStore(STORE_VOICE_SAMPLES).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Could not delete voice sample.'));
  });
}

export async function clearAllVoiceSamples(): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_VOICE_SAMPLES, 'readwrite');
    tx.objectStore(STORE_VOICE_SAMPLES).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Could not clear voice samples.'));
  });
}
