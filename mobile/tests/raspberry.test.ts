/*
 * Tests des sessions sur un Raspberry Pi : Pi proposés, leur état et la durée
 * active d'une session.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { dureeActive, etatPi, pisDuCompte } from '../src/features/sessions/raspberry.ts';
import type { Device, AnalysisSession } from '../src/features/sessions/types/sessions.types.ts';

const appareil = (modif: Partial<Device> = {}): Device => ({
  id: 'pi',
  name: 'Raspberry Pi',
  type: 'raspberry',
  model: null,
  captureEligible: true,
  current: false,
  openSessionId: null,
  keyStatus: 'active',
  online: true,
  ...modif,
});

const session = (modif: Partial<AnalysisSession> = {}): AnalysisSession => ({
  id: 's',
  status: 'running',
  createdAt: '2026-12-03T10:00:00.000Z',
  startedAt: '2026-12-03T10:00:00.000Z',
  endedAt: null,
  durationSeconds: 0,
  pausedSeconds: 0,
  pausedSince: null,
  captureCount: 0,
  alertCount: 0,
  score: null,
  devices: [],
  pauses: [],
  ...modif,
});

const a = (heure: string) => Date.parse(`2026-12-03T${heure}.000Z`);

test('pisDuCompte : seulement les Raspberry Pi, sans ceux à la clé révoquée', () => {
  const pis = pisDuCompte([
    appareil({ id: 'actif' }),
    appareil({ id: 'revoque', keyStatus: 'revoked' }),
    appareil({ id: 'attente', keyStatus: 'pending' }),
    appareil({ id: 'tel', type: 'mobile', keyStatus: null, online: null }),
  ]);
  assert.deepEqual(
    pis.map((p) => p.id),
    ['actif', 'attente'],
  );
});

test('etatPi : en ligne, hors ligne, en attente', () => {
  assert.equal(etatPi(appareil()).utilisable, true);
  assert.equal(etatPi(appareil({ online: false })).libelle, 'Hors ligne');
  assert.equal(etatPi(appareil({ online: false })).utilisable, false);
  assert.equal(etatPi(appareil({ keyStatus: 'pending' })).utilisable, false);
});

test('etatPi : une session lancée se rejoint, même Pi coupé', () => {
  const etat = etatPi(appareil({ openSessionId: 's', online: false }));
  assert.equal(etat.libelle, 'En session');
  assert.equal(etat.utilisable, true);
});

test('dureeActive : du début à maintenant, pauses retirées', () => {
  assert.equal(dureeActive(session(), a('10:05:00')), 300);
  const avecPauses = session({
    pauses: [
      { startedAt: '2026-12-03T10:01:00.000Z', endedAt: '2026-12-03T10:02:00.000Z' },
      { startedAt: '2026-12-03T10:04:00.000Z', endedAt: null },
    ],
  });
  // Pause en cours depuis 10:04 : la durée ne bouge plus.
  assert.equal(dureeActive(avecPauses, a('10:05:00')), 180);
  assert.equal(dureeActive(avecPauses, a('10:30:00')), 180);
});

test('dureeActive : arrêtée à la fin, 0 avant le lancement', () => {
  const finie = session({ status: 'ended', endedAt: '2026-12-03T10:10:00.000Z' });
  assert.equal(dureeActive(finie, a('12:00:00')), 600);
  assert.equal(dureeActive(session({ status: 'setup', startedAt: null }), a('10:05:00')), 0);
});
