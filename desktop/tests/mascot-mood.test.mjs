import test from 'node:test';
import assert from 'node:assert/strict';
import {calmMood, exaggeratePose, nextMood, POSE_LIMITS} from '../src/mascot-mood.js';
import {mascotPose} from '../src/mascot-pose.js';

const run = (assessment, ms, mood = calmMood(), options) => {
  for (let t = 0; t < ms; t += 16) mood = nextMood(mood, assessment, true, 16, options);
  return mood;
};
const bad = {state: 'bad', regions: {head: 'bad', neck: 'good'}};
const warning = {state: 'warning', regions: {head: 'warning'}};
const good = {state: 'good', regions: {head: 'good'}};

test('alert rises fully on bad posture, halfway on warning, and falls when tracking is lost', () => {
  assert.ok(run(bad, 2500).alert > 95);
  const half = run(warning, 2500).alert;
  assert.ok(half > 40 && half < 50, String(half));
  assert.ok(run({state: 'unknown'}, 1500, run(bad, 2500)).alert < 5);
  assert.deepEqual(nextMood(run(bad, 2500), bad, false, 16), calmMood());
});

test('the donkey slumps further and shakes harder the longer bad posture lasts', () => {
  const early = run(bad, 3000), late = run(bad, 22000);
  assert.ok(late.slump > early.slump + 30);
  assert.ok(late.slump > 95);
  assert.equal(run(warning, 5000).slump < 1, true, 'warning alone does not slump');
  const peak = mood => {
    let max = 0;
    for (let t = 0; t < 1000; t += 16) {
      mood = nextMood(mood, bad, true, 16);
      max = Math.max(max, Math.abs(mood.shake));
    }
    return max;
  };
  assert.ok(peak(late) > peak(early));
});

test('reduced motion keeps expressions but removes shaking and the joy hop', () => {
  const mood = run(bad, 5000, calmMood(), {reduced: true});
  assert.ok(mood.alert > 95);
  assert.equal(mood.shake, 0);
  const after = nextMood(mood, good, true, 16, {reduced: true});
  assert.equal(after.label, 'joy');
  assert.equal(after.joy, 0);
});

test('joy only follows real strain, cuts the alert, then fades out', () => {
  assert.equal(run(good, 2000).joy, 0, 'no joy without a previous problem');
  assert.equal(nextMood(run(bad, 1000), good, true, 16).label, 'calm', 'a brief dip is not celebrated');
  let mood = nextMood(run(bad, 4000), good, true, 16);
  assert.equal(mood.label, 'joy');
  assert.equal(mood.alert, 0);
  mood = run(good, 550, mood);
  assert.ok(mood.joy > 90);
  mood = run(good, 700, mood);
  assert.equal(mood.joy, 0);
  assert.equal(mood.label, 'calm');
});

test('exaggeration amplifies only faulty regions, keeps direction and stays in range', () => {
  const frame = {state: 'bad', regions: {head: 'bad', neck: 'good'}, metrics: {headPitch: 22, headTilt: 10, neckForward: 0.2, neckSource: 'world'}};
  const pose = mascotPose(frame);
  const shown = exaggeratePose(pose, frame, 100);
  assert.ok(shown.pitch >= 55, 'a bad head drop is shown deeply bowed');
  assert.ok(shown.roll < 0 && Math.abs(shown.roll) > Math.abs(pose.roll));
  assert.equal(shown.forward, pose.forward, 'a good neck is not exaggerated');
  assert.deepEqual(exaggeratePose(pose, frame, 0), {...pose, pitch: pose.pitch, roll: pose.roll});
  const extreme = exaggeratePose(mascotPose({...frame, metrics: {headPitch: 55, headTilt: -40}}), frame, 100);
  for (const axis of Object.keys(POSE_LIMITS)) {
    assert.ok(extreme[axis] >= POSE_LIMITS[axis][0] && extreme[axis] <= POSE_LIMITS[axis][1], axis);
  }
  const resting = mascotPose(frame, false);
  assert.equal(exaggeratePose(resting, frame, 100), resting);
});

test('a bad torso or uneven shoulders are exaggerated, a good back is left alone', () => {
  const frame = {state: 'bad', view: 'front', regions: {torso: 'bad', shoulders: 'bad'}, metrics: {torsoTilt: -6, shoulderTilt: 14}};
  const pose = mascotPose(frame);
  const shown = exaggeratePose(pose, frame, 100);
  assert.ok(shown.torsoRoll >= 20, String(shown.torsoRoll));
  assert.ok(shown.shoulders >= 16, String(shown.shoulders));
  const fine = {...frame, regions: {torso: 'good', shoulders: 'good'}};
  assert.equal(exaggeratePose(pose, fine, 100).torsoRoll, pose.torsoRoll);
});
