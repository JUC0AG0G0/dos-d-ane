import test from 'node:test';
import assert from 'node:assert/strict';
import {createPostureAlerts, facingOf, verdicts} from '../src/posture-alerts.js';

const body = () => Array.from({length: 33}, () => ({x: 0.5, y: 0.5, visibility: 0.9}));
function profile(state, torsoTilt) {
  const landmarks = body();
  landmarks[0] = {x: 0.6, y: 0.3, visibility: 0.9}; // nose ahead of the ear: facing right
  landmarks[7] = {x: 0.5, y: 0.3, visibility: 0.9};
  return {
    state, view: 'profile', landmarks,
    regions: {torso: state === 'bad' ? 'bad' : 'good'},
    metrics: {torsoTilt, headPitch: 5},
  };
}
const leaningForward = profile('bad', 20);
const leaningBack = profile('bad', -20);
const upright = profile('good', 2);
const away = {state: 'unknown', landmarks: []};
const front = {state: 'bad', view: 'front', landmarks: body(), regions: {shoulders: 'bad'}, metrics: {}};

function run(alerts, assessment, from, to, events = []) {
  for (let t = from; t < to; t += 500) events.push(...alerts.observe(assessment, t));
  return events;
}

test('profile lean direction picks forward or backward trunk alerts', () => {
  assert.equal(facingOf(leaningForward), 1);
  assert.equal(verdicts(leaningForward).forward, 'TRUNK_FORWARD');
  assert.equal(verdicts(leaningBack).backward, 'TRUNK_BACKWARD');
  assert.equal(verdicts(away), null);
  assert.equal(verdicts(front).lateral, 'LATERAL');
});

test('an alert starts after 1 min of bad posture and ends with the same clientId', () => {
  const alerts = createPostureAlerts({tag: 't'});
  assert.deepEqual(run(alerts, leaningForward, 0, 59000), [], 'no alert before the 1 min confirmation');
  const started = run(alerts, leaningForward, 59000, 61000);
  assert.equal(started.length, 1);
  assert.equal(started[0].phase, 'start');
  assert.equal(started[0].type, 'TRUNK_FORWARD');
  assert.equal(started[0].angles.trunk, 20);
  assert.deepEqual(started[0].causes, {TRUNK_FORWARD: 100});
  const ended = run(alerts, upright, 61000, 121000);
  assert.equal(ended.length, 1);
  assert.equal(ended[0].phase, 'end');
  assert.equal(ended[0].clientId, started[0].clientId);
  assert.equal(ended[0].startedAt, started[0].startedAt);
});

test('the same cause waits 10 min before alerting again', () => {
  const alerts = createPostureAlerts({tag: 't'});
  run(alerts, leaningForward, 0, 61000);
  const [end] = run(alerts, upright, 61000, 121000);
  const soon = run(alerts, leaningForward, 121000, 300000);
  assert.deepEqual(soon.filter(e => e.phase === 'start'), []);
  const later = run(alerts, leaningForward, 300000, end.endedAt + 600000 + 1000);
  assert.equal(later.filter(e => e.phase === 'start').length, 1);
});

test('lateral posture alerts locally without a server type', () => {
  const alerts = createPostureAlerts({tag: 't'});
  const [start] = run(alerts, front, 0, 61000);
  assert.equal(start.name, 'LATERAL');
  assert.equal(start.type, null);
});

test('sitting too long raises IMMOBILE, ended by a break', () => {
  const alerts = createPostureAlerts({tag: 't', options: {maxMs: 5000, breakMs: 2000}});
  const start = run(alerts, upright, 0, 6000).filter(e => e.name === 'IMMOBILE');
  assert.equal(start.length, 1);
  assert.equal(start[0].type, 'IMMOBILE');
  const end = run(alerts, away, 6000, 9000).filter(e => e.name === 'IMMOBILE');
  assert.equal(end.length, 1);
  assert.equal(end[0].phase, 'end');
});

test('close ends every open alert (pause or stop)', () => {
  const alerts = createPostureAlerts({tag: 't'});
  run(alerts, leaningForward, 0, 61000);
  const closed = alerts.close(62000);
  assert.equal(closed.length, 1);
  assert.equal(closed[0].phase, 'end');
  assert.equal(closed[0].endedAt, 62000);
  assert.deepEqual(alerts.close(63000), []);
});

test('a session pause restarts the sitting timer instead of re-alerting at once', () => {
  const alerts = createPostureAlerts({tag: 't', options: {maxMs: 5000, breakMs: 2000}});
  run(alerts, upright, 0, 6000);
  alerts.close(6000);
  const resumed = run(alerts, upright, 7000, 9000).filter(e => e.name === 'IMMOBILE');
  assert.deepEqual(resumed, []);
});
