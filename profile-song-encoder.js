import { Mp3Encoder } from './profile-mp3-lame.js?v=1';

const i16 = v => Math.max(-1, Math.min(1, v)) * (v < 0 ? 32768 : 32767);
export function encodeProfileMp3({ left, right, kbps, sampleRate, channels }) {
  const count = right ? channels : 1;
  const encoder = new Mp3Encoder(count, sampleRate, kbps);
  const size = 1152, l = new Int16Array(size), r = new Int16Array(size), parts = [];
  for (let start = 0; start < left.length; start += size) {
    const n = Math.min(size, left.length - start);
    for (let i = 0; i < n; i++) {
      const a = left[start + i], b = right?.[start + i] ?? a;
      l[i] = i16(count === 1 ? (a + b) * .5 : a);
      if (count === 2) r[i] = i16(b);
    }
    const chunk = encoder.encodeBuffer(l.subarray(0,n), count === 2 ? r.subarray(0,n) : undefined);
    if (chunk.length) parts.push(new Uint8Array(chunk));
  }
  const last = encoder.flush();
  if (last.length) parts.push(new Uint8Array(last));
  const result = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const part of parts) { result.set(part, offset); offset += part.length; }
  return result.buffer;
}
if (typeof self !== 'undefined') self.onmessage = ({ data }) => {
  try {
    const bytes = encodeProfileMp3(data);
    self.postMessage({ bytes }, [bytes]);
  } catch { self.postMessage({ error: true }); }
};
