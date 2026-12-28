import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { fmtTime, pickAudioMime } from './useAudioRecorder.js';

test('ConnectChat aceita WebM quando o navegador não oferece Ogg ou MP4', () => {
  const original = globalThis.MediaRecorder;
  globalThis.MediaRecorder = { isTypeSupported: (type) => type === 'audio/webm;codecs=opus' };
  try {
    assert.equal(pickAudioMime(), null);
    assert.equal(pickAudioMime({ allowWebm: true }), 'audio/webm;codecs=opus');
    assert.equal(fmtTime(65), '01:05');
  } finally {
    if (original === undefined) delete globalThis.MediaRecorder;
    else globalThis.MediaRecorder = original;
  }
});
