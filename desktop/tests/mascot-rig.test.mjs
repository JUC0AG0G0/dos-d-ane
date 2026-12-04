import test from 'node:test';
import assert from 'node:assert/strict';
import {IDLE_TARGETS, mascotSpeech, mascotTargets} from '../src/mascot-rig.js';

test('mascot rests when tracking is off or unknown', () => {
  const frame = {state: 'bad', metrics: {neckForward: .4, neckSource: 'world'}, regions: {neck: 'bad'}};
  assert.deepEqual(mascotTargets(frame, false), IDLE_TARGETS);
  assert.deepEqual(mascotTargets({...frame, state: 'unknown'}), IDLE_TARGETS);
  assert.deepEqual(mascotTargets(null), IDLE_TARGETS);
});

test('forward head and looking down both push the head forward', () => {
  const neck = mascotTargets({state: 'bad', metrics: {neckForward: .45, neckSource: 'world'}, regions: {neck: 'bad'}});
  assert.equal(neck.forward, 1);
  assert.equal(neck.level, 'bad');
  assert.equal(neck.issue, 'forward');
  assert.ok(neck.slouch > 0, 'the upper back follows the neck when hips are hidden');
  const down = mascotTargets({state: 'warning', metrics: {headPitch: 22.5}, regions: {head: 'warning'}});
  assert.equal(down.forward, .5);
  assert.equal(down.issue, 'forward');
  assert.equal(mascotTargets({state: 'good', metrics: {headPitch: -30}}).forward, 0);
});

test('head tilt mirrors the preview for both roll sources', () => {
  // Landmarks: image y-down, positive means the right eye is lower.
  const landmark = mascotTargets({state: 'bad', metrics: {headTilt: 20}, regions: {head: 'bad'}});
  // Face matrix: y-up, so the same tilt has the opposite sign.
  const matrix = mascotTargets({state: 'bad', metrics: {headTilt: -20, headYaw: 0}, face: {}, regions: {head: 'bad'}});
  assert.equal(landmark.headTilt, 20);
  assert.equal(matrix.headTilt, 20);
  assert.equal(landmark.issue, 'tilt');
});

test('torso and shoulders map to the right issue for the view', () => {
  const front = mascotTargets({state: 'bad', view: 'front', metrics: {torsoTilt: 20, shoulderTilt: 30}, regions: {torso: 'bad'}});
  assert.equal(front.torsoRoll, -15);
  assert.equal(front.shoulderTilt, 15);
  assert.equal(front.issue, 'shoulders');
  const side = mascotTargets({
    state: 'bad', view: 'profile', metrics: {torsoTilt: 15},
    landmarks: Object.assign([], {0: {x: .6, y: .2, visibility: 1}, 7: {x: .5, y: .2, visibility: 1}}),
    regions: {torso: 'bad'},
  });
  assert.equal(side.slouch, .5);
  assert.equal(side.issue, 'slouch');
  assert.equal(mascotTargets({state: 'good', metrics: {}}).issue, null);
});

test('worst region wins and speech follows the level', () => {
  const frame = {state: 'bad', metrics: {shoulderTilt: 14, neckForward: .25, neckSource: 'world'}, regions: {neck: 'warning', shoulders: 'bad'}};
  assert.equal(mascotTargets(frame).issue, 'shoulders');
  assert.match(mascotSpeech('bad', 'shoulders'), /ÉPAULES/);
  assert.equal(mascotSpeech('idle', null, false), 'Au repos');
  assert.match(mascotSpeech('idle', null, true), /caméra/);
  assert.match(mascotSpeech('good'), /Respect/);
});
