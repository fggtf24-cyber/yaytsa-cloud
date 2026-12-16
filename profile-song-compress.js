import { SONG_MAX, SONG_UPLOAD_MAX } from './profile-song.js?v=1';

export const MAX_COMPRESS_SECONDS = 12 * 60;
export function songEncodingPlan(duration) {
  if (!Number.isFinite(duration) || duration <= 0 || duration > MAX_COMPRESS_SECONDS) return null;
  const budget = (SONG_MAX * 8 * .94) / (duration * 1000);
  const kbps = [192, 160, 128, 112, 96, 80, 64, 56, 48].find(n => n <= budget);
  return kbps ? { kbps, sampleRate: kbps >= 112 ? 44100 : 32000, channels: kbps < 96 ? 1 : 2 } : null;
}

function readDuration(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), audio = document.createElement('audio');
    let done = false;
    const finish = (ok, value) => {
      if (done) return; done = true;
      clearTimeout(timer);
      audio.removeAttribute('src'); audio.load(); URL.revokeObjectURL(url);
      if (ok) resolve(value); else reject(value);
    };
    const timer = setTimeout(() => finish(false, Error('MP3 metadata timeout')), 12000);
    audio.preload = 'metadata';
    audio.addEventListener('loadedmetadata', () => finish(true, audio.duration), { once: true });
    audio.addEventListener('error', () => finish(false, Error('Unreadable MP3 metadata')), { once: true });
    audio.src = url;
  });
}

export async function compressProfileSong(file) {
  if (file.size <= SONG_MAX) return file;
  if (file.size > SONG_UPLOAD_MAX) throw Error('Input too large');
  const duration = await readDuration(file), plan = songEncodingPlan(duration);
  if (!plan) throw Error('Compression duration limit');
  const Offline = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
  if (!Offline || !globalThis.Worker) throw Error('Audio encoding unsupported');
  const pcm = await new Offline(2, 1, plan.sampleRate).decodeAudioData(await file.arrayBuffer());
  if (pcm.duration > MAX_COMPRESS_SECONDS || pcm.duration > duration + 2) throw Error('Inconsistent MP3 duration');
  const left = pcm.getChannelData(0).slice(), right = pcm.numberOfChannels > 1 ? pcm.getChannelData(1).slice() : null;
  const bytes = await new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./profile-song-encoder.js?v=1', import.meta.url), { type: 'module' });
    const timer = setTimeout(() => finish(null, Error('MP3 encoding timeout')), 120000);
    function finish(output, error) {
      clearTimeout(timer); worker.terminate();
      if (error) reject(error); else resolve(output);
    }
    worker.onmessage = ({ data }) => data?.bytes instanceof ArrayBuffer ? finish(data.bytes) : finish(null, Error('MP3 encoding failed'));
    worker.onerror = () => finish(null, Error('MP3 encoder unavailable'));
    try { worker.postMessage({ ...plan, left, right }, right ? [left.buffer, right.buffer] : [left.buffer]); }
    catch (error) { finish(null, error); }
  });
  if (!bytes.byteLength || bytes.byteLength > SONG_MAX) throw Error('Compressed MP3 outside size budget');
  return new Blob([bytes], { type: 'audio/mpeg' });
}
