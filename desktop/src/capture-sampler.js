import {cocoToMediaPipe, valid, visibility} from './pose/landmarks.js';

// Points du squelette au format de POST /analysis-sessions/:id/captures :
// 17 articulations COCO en pixels, sans image. Une capture toutes les 10 s,
// la cadence calme du Raspberry Pi.
export const CAPTURE_INTERVAL_MS = 10 * 1000;
export const MIN_KEYPOINTS = 5;

export const COCO_BODY_PARTS = [
  'nose', 'left_eye', 'right_eye', 'left_ear', 'right_ear',
  'left_shoulder', 'right_shoulder', 'left_elbow', 'right_elbow',
  'left_wrist', 'right_wrist', 'left_hip', 'right_hip',
  'left_knee', 'right_knee', 'left_ankle', 'right_ankle',
];

/** Points 33 (format MediaPipe, coordonnées 0-1) → points COCO en pixels. */
export function toCocoKeypoints(landmarks, width, height) {
  if (!Array.isArray(landmarks) || !(width > 0 && height > 0)) return [];
  const keypoints = [];
  COCO_BODY_PARTS.forEach((bodyPart, i) => {
    const point = landmarks[cocoToMediaPipe[i]];
    if (!valid(point)) return;
    keypoints.push({
      bodyPart,
      x: Math.max(0, Math.min(width, Math.round(point.x * width))),
      y: Math.max(0, Math.min(height, Math.round(point.y * height))),
      confidence: Math.round(Math.max(0, Math.min(1, visibility(point))) * 1000) / 1000,
    });
  });
  return keypoints;
}

export function createCaptureSampler({intervalMs = CAPTURE_INTERVAL_MS} = {}) {
  let last = -Infinity;
  return {
    /** Capture à envoyer maintenant, ou null. */
    sample(landmarks, width, height, now) {
      if (now - last < intervalMs) return null;
      const keypoints = toCocoKeypoints(landmarks, width, height);
      if (keypoints.length < MIN_KEYPOINTS) return null;
      last = now;
      return {
        capturedAt: new Date(now).toISOString(),
        imageWidth: Math.round(width),
        imageHeight: Math.round(height),
        keypoints,
      };
    },
    reset() {
      last = -Infinity;
    },
  };
}
