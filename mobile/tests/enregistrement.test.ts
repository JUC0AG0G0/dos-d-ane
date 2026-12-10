/*
 * Tests de la session d'enregistrement : animation de la mascotte d'exemple,
 * compte à rebours, Pi proposé.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  avancementDemo,
  chrono,
  DEMO_MS,
  melanger,
  piEnregistrable,
  POSES,
  secondesRestantes,
} from '../src/features/sessions/enregistrement.ts';
import type { Device } from '../src/features/sessions/types/sessions.types.ts';

test('la démonstration part de la posture normale, tient la posture, puis revient', () => {
  assert.equal(avancementDemo(0), 0);
  assert.equal(avancementDemo(2500), 1);
  assert.equal(avancementDemo(DEMO_MS - 1) < 0.01, true);
  assert.equal(avancementDemo(DEMO_MS), 0);
  const milieu = avancementDemo(1500);
  assert.equal(milieu > 0 && milieu < 1, true);
});

test('melanger va d’une posture à l’autre', () => {
  const a = POSES.GOOD;
  const b = POSES.NECK_FLEXION;
  assert.deepEqual(melanger(a, b, 0), a);
  assert.deepEqual(melanger(a, b, 1), b);
  assert.equal(melanger(a, b, 0.5).telephone, 0.5);
});

test('compte à rebours : arrondi à la seconde supérieure, jamais négatif', () => {
  const fin = '2026-12-09T13:30:42.000Z';
  assert.equal(secondesRestantes(fin, Date.parse(fin) - 24_200), 25);
  assert.equal(secondesRestantes(fin, Date.parse(fin) + 3_000), 0);
  assert.equal(chrono(25), '0:25');
  assert.equal(chrono(125), '2:05');
});

const pi = (modif: Partial<Device>): Device => ({
  id: 'pi',
  name: 'Pi',
  type: 'raspberry',
  model: null,
  captureEligible: true,
  current: false,
  openSessionId: null,
  keyStatus: 'active',
  online: true,
  ...modif,
});

test('un enregistrement se lance seulement sur un Pi en ligne et libre', () => {
  assert.equal(piEnregistrable(pi({})), true);
  assert.equal(piEnregistrable(pi({ online: false })), false);
  assert.equal(piEnregistrable(pi({ openSessionId: 's' })), false);
  assert.equal(piEnregistrable(pi({ keyStatus: 'pending' })), false);
});
