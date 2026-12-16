import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WAVE_BARS, waveEnvelope, wavePath } from './voice-wave.js';

test('waveform uses actual amplitude and keeps silence short', () => {
  const quiet = new Float32Array(3600);
  quiet.fill(.7, 1200, 1800);
  const wave = waveEnvelope(quiet);
  assert.equal(wave.length, WAVE_BARS);
  assert.ok(wave.startsWith('000000000000999999'));
  assert.ok(wave.endsWith('000000000000'));
  assert.equal(waveEnvelope(new Float32Array(36)), '0'.repeat(36));
});
test('wave path always renders 36 bounded bars and rejects invalid input', () => {
  const p = wavePath('9'.repeat(36));
  assert.equal(p.match(/M\d+ 2v20/g).length, WAVE_BARS);
  assert.equal(wavePath('<svg>'), wavePath());
  assert.equal(waveEnvelope(new Float32Array([0.1])).length, WAVE_BARS);
});
