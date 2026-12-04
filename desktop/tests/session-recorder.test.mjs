import test from 'node:test';
import assert from 'node:assert/strict';
import {colorFor, createSessionRecorder, scoreOf} from '../src/session-recorder.js';

const person = Array.from({length: 33}, () => ({x: 0.5, y: 0.5, visibility: 0.9}));

test('colorFor maps posture states to the server colours', () => {
  assert.equal(colorFor({state: 'good'}), 'green');
  assert.equal(colorFor({state: 'warning'}), 'orange');
  assert.equal(colorFor({state: 'bad'}), 'red');
  assert.equal(colorFor({state: 'unknown', landmarks: person}), 'ignored');
  assert.equal(colorFor({state: 'unknown', landmarks: []}), 'absent');
  assert.equal(colorFor(null), 'absent');
});

test('scoreOf is the share of green time among judged time, like the Pi', () => {
  assert.equal(scoreOf({green: 3, orange: 1, red: 0, ignored: 50, absent: 50}), 75);
  assert.equal(scoreOf({green: 0, orange: 0, red: 0, ignored: 5, absent: 5}), null);
});

test('a summary is produced every 5 minutes with whole seconds', () => {
  const recorder = createSessionRecorder({tag: 't'});
  const t0 = Date.parse('2026-10-22T10:00:00.000Z');
  let summary = null;
  for (let t = 0; t <= 300000 && !summary; t += 100) {
    recorder.observe(t < 225000 ? 'green' : 'red', t0 + t);
    summary = recorder.tick(t0 + t);
  }
  assert.ok(summary);
  assert.equal(summary.clientId, 'res_t_1');
  assert.equal(summary.periodStart, '2026-10-22T10:00:00.000Z');
  assert.equal(summary.periodEnd, '2026-10-22T10:05:00.000Z');
  assert.equal(summary.secondsGreen, 225);
  assert.equal(summary.secondsRed, 75);
  assert.equal(summary.score, 75);
});

test('gaps without frames count as absent, and flush closes a partial period', () => {
  const recorder = createSessionRecorder({tag: 't'});
  recorder.observe('green', 0);
  recorder.observe('green', 1000);
  recorder.observe('green', 11000); // 10 s without frames
  assert.equal(recorder.tick(20000), null);
  const partial = recorder.flush(20000);
  assert.equal(partial.secondsGreen, 1);
  assert.equal(partial.secondsAbsent, 19);
  assert.equal(partial.score, 100);
  assert.equal(recorder.flush(30000), null, 'nothing more to flush after a pause');
});
