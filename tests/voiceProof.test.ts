// Ishga tushirish: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickVoiceFormat, clampVoiceSeconds, formatVoiceTime } from '../src/utils/voiceProof.ts';

test('ovoz formati, davomiylik, vaqt', () => {
  assert.equal(pickVoiceFormat((m) => m.startsWith('audio/webm'))?.ext, 'webm');
  assert.equal(pickVoiceFormat((m) => m.startsWith('audio/webm'))?.base, 'audio/webm');
  assert.deepEqual(pickVoiceFormat((m) => m === 'audio/mp4'), { mime: 'audio/mp4', base: 'audio/mp4', ext: 'm4a' });
  assert.equal(pickVoiceFormat(() => false), null);
  assert.equal(pickVoiceFormat(() => { throw new Error('x'); }), null);
  assert.deepEqual([300, 1400, 42_600, 120_000].map(clampVoiceSeconds), [1, 1, 43, 90]);
  assert.deepEqual([0, 9, 75, 90].map(formatVoiceTime), ['0:00', '0:09', '1:15', '1:30']);
});
