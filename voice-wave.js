export const WAVE_BARS = 36;
const defaultWave = '2'.repeat(WAVE_BARS);
export const validWave = wave => typeof wave === 'string' && /^[0-9]{36}$/.test(wave);

export function waveEnvelope(samples) {
  if (!samples.length) return defaultWave;
  const levels = [];
  for (let i = 0; i < WAVE_BARS; i++) {
    const start = Math.floor(samples.length * i / WAVE_BARS);
    const end = Math.min(samples.length, Math.max(start + 1, Math.floor(samples.length * (i + 1) / WAVE_BARS)));
    const step = Math.max(1, Math.floor((end - start) / 1600));
    let sum = 0, count = 0;
    for (let j = start; j < end; j += step) { sum += samples[j] ** 2; count++; }
    levels.push(count ? Math.sqrt(sum / count) : 0);
  }
  const ceiling = Math.max(.03, ...levels);
  return levels.map(level => Math.round(Math.sqrt(level / ceiling) * 9)).join('');
}

export function wavePath(wave) {
  const shape = validWave(wave) ? wave : defaultWave;
  return Array.from(shape, (height, i) => {
    const x = 2 + i * 4, reach = 1 + Number(height);
    return `M${x} ${12 - reach}v${2 * reach}`;
  }).join(' ');
}

export async function decodeVoiceWave(data) {
  const Context = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
  if (!Context || !data || data.length > 3000000) return '';
  try {
    const raw = atob(data.slice(data.indexOf(',') + 1));
    const bytes = Uint8Array.from(raw, c => c.charCodeAt(0));
    const decoded = await new Context(1, 1, 8000).decodeAudioData(bytes.buffer);
    return waveEnvelope(decoded.getChannelData(0));
  } catch { return ''; }
}
