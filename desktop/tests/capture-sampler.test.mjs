import test from 'node:test';
import assert from 'node:assert/strict';
import {COCO_BODY_PARTS, createCaptureSampler, toCocoKeypoints} from '../src/capture-sampler.js';
import {normalizeCoco} from '../src/pose/landmarks.js';

const coco = COCO_BODY_PARTS.map((_, i) => ({x: 100 + i * 10, y: 50 + i * 20, score: 0.9}));

test('MediaPipe-layout landmarks round-trip back to named COCO pixels', () => {
  const landmarks = normalizeCoco(coco, 640, 480);
  const keypoints = toCocoKeypoints(landmarks, 640, 480);
  assert.equal(keypoints.length, 17);
  assert.deepEqual(keypoints[0], {bodyPart: 'nose', x: 100, y: 50, confidence: 0.9});
  assert.equal(keypoints[16].bodyPart, 'right_ankle');
  assert.equal(keypoints[16].y, 370);
});

test('uncertain or off-image points are left out', () => {
  const landmarks = normalizeCoco(coco, 640, 480);
  landmarks[0] = {x: 0.5, y: 0.5, visibility: 0.2};
  landmarks[11] = {x: 1.2, y: 0.5, visibility: 0.9};
  const parts = toCocoKeypoints(landmarks, 640, 480).map(k => k.bodyPart);
  assert.ok(!parts.includes('nose'));
  assert.ok(!parts.includes('left_shoulder'));
});

test('sampler sends at most one capture every 10 s and skips sparse frames', () => {
  const sampler = createCaptureSampler();
  const landmarks = normalizeCoco(coco, 640, 480);
  assert.ok(sampler.sample(landmarks, 640, 480, 0));
  assert.equal(sampler.sample(landmarks, 640, 480, 5000), null);
  const later = sampler.sample(landmarks, 640, 480, 10000);
  assert.equal(later.imageWidth, 640);
  assert.equal(later.capturedAt, new Date(10000).toISOString());
  assert.equal(sampler.sample(landmarks.slice(0, 3), 640, 480, 30000), null);
});
