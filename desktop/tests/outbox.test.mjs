import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import outboxModule from '../electron/outbox.cjs';
import inputModule from '../electron/analysis-input.cjs';

const {createOutbox, outcome, nextDelay} = outboxModule;
const {cleanCapture, cleanEvent, cleanSummary} = inputModule;

const tempFile = async () =>
  path.join(await fs.mkdtemp(path.join(os.tmpdir(), 'dosdane-outbox-')), 'outbox.json');
const failure = status => Object.assign(new Error('x'), {status});
const manualTimers = () => ({setTimeout: () => 1, clearTimeout() {}});

test('outcome sorts retries, holds and drops', () => {
  assert.equal(outcome(null), 'done');
  assert.equal(outcome(failure(undefined)), 'retry');
  assert.equal(outcome(failure(503)), 'retry');
  assert.equal(outcome(failure(401)), 'hold');
  assert.equal(outcome(failure(409)), 'drop');
  assert.equal(nextDelay(0), 2000);
  assert.equal(nextDelay(40000), 30000);
});

test('messages are sent in order, kept while offline, and survive a restart', async () => {
  const file = await tempFile();
  const sent = [];
  let online = false;
  const send = async (method, route) => {
    if (!online) throw failure(undefined);
    sent.push(route);
  };
  const box = createOutbox({file, send, owner: () => 'u1', timers: manualTimers(), log() {}});
  box.add('POST', '/a');
  await box.flush();
  box.add('POST', '/b');
  assert.deepEqual(box.state(), {pending: 2, status: 'offline'});
  await box.settled();

  const reopened = createOutbox({file, send, owner: () => 'u1', timers: manualTimers(), log() {}});
  await reopened.ready;
  online = true;
  await reopened.flush();
  assert.deepEqual(sent, ['/a', '/b']);
  assert.deepEqual(reopened.state(), {pending: 0, status: 'idle'});
});

test('refused messages are dropped and other accounts wait for their owner', async () => {
  const file = await tempFile();
  const sent = [];
  let who = 'u1';
  const send = async (method, route) => {
    if (route === '/bad') throw failure(400);
    sent.push(`${who}${route}`);
  };
  const box = createOutbox({file, send, owner: () => who, timers: manualTimers(), log() {}});
  box.add('POST', '/bad');
  box.add('POST', '/ok');
  await box.flush();
  who = 'u2';
  box.add('POST', '/other');
  await box.flush();
  assert.deepEqual(sent, ['u1/ok', 'u2/other']);
});

test('analysis input keeps only the fields the server accepts', () => {
  const event = cleanEvent({
    clientId: 'evt_a_1', type: 'TRUNK_FORWARD', phase: 'end',
    startedAt: '2026-10-22T10:00:00.000Z', endedAt: '2026-10-22T10:02:00.000Z',
    headAngleAvg: 12.345, trunkAngleAvg: 400, causes: {TRUNK_FORWARD: 99.6, LATERAL: 4}, extra: 1,
  });
  assert.deepEqual(event, {
    clientId: 'evt_a_1', type: 'TRUNK_FORWARD', phase: 'end',
    startedAt: '2026-10-22T10:00:00.000Z', endedAt: '2026-10-22T10:02:00.000Z',
    headAngleAvg: 12.3, trunkAngleAvg: 180, causes: {TRUNK_FORWARD: 100},
  });
  assert.equal(
    cleanEvent({clientId: 'evt', type: 'LATERAL', phase: 'start', startedAt: '2026-10-22T10:00:00.000Z'}),
    null,
  );
  assert.equal(cleanSummary({clientId: 'res_1', periodStart: 'hier'}), null);
  const capture = cleanCapture({
    capturedAt: '2026-10-22T10:00:00.000Z', imageWidth: 640, imageHeight: 480,
    keypoints: [{bodyPart: 'nose', x: 700, y: 10}, {bodyPart: 'nose', x: 1, y: 1}, {bodyPart: 'tail', x: 1, y: 1}],
  });
  assert.deepEqual(capture.keypoints, [{bodyPart: 'nose', x: 640, y: 10}]);
});

test('a capture whose answer timed out is not sent twice', () => {
  const timeout = Object.assign(new Error('t'), {name: 'TimeoutError'});
  assert.equal(outcome(timeout, {route: '/analysis-sessions/x/captures'}), 'drop');
  assert.equal(outcome(timeout, {route: '/analysis-sessions/x/stop'}), 'retry');
  assert.equal(outcome(failure(503), {route: '/analysis-sessions/x/captures', attempts: 5}), 'drop');
});

test('a full queue drops old captures before anything important', async () => {
  const file = await tempFile();
  const {MAX_ITEMS} = outboxModule;
  const box = createOutbox({
    file, send: async () => { throw failure(undefined); }, owner: () => 'u1', timers: manualTimers(), log() {},
  });
  await box.ready;
  box.add('POST', '/s/stop');
  await box.flush();
  for (let i = 0; i < MAX_ITEMS; i++) box.add('POST', '/s/captures', {i});
  await box.settled();
  const saved = JSON.parse(await fs.readFile(file, 'utf8'));
  assert.equal(saved.length, MAX_ITEMS);
  assert.equal(saved[0].route, '/s/stop');
});
