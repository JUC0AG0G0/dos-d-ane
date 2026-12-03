/*
 * Tests du bilan d'une session sur un Raspberry Pi : score pondéré par le
 * temps suivi, répartition du temps, fusion des alertes.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { dureeLisible, fusionnerAlertes, totauxPosture } from '../src/features/sessions/bilan.ts';
import type { PostureEvent, PostureSummary } from '../src/features/sessions/types/sessions.types.ts';

const resume = (modif: Partial<PostureSummary>): PostureSummary => ({
  id: 'r',
  clientId: 'res_1',
  deviceId: 'pi',
  periodStart: '2026-12-03T10:00:00.000Z',
  periodEnd: '2026-12-03T10:05:00.000Z',
  score: null,
  secondsGreen: 0,
  secondsOrange: 0,
  secondsRed: 0,
  secondsIgnored: 0,
  secondsAbsent: 0,
  ...modif,
});

const alerte = (id: string, debut: string, fin: string | null = null): PostureEvent => ({
  id,
  clientId: `evt_${id}`,
  deviceId: 'pi',
  type: 'FORWARD_HEAD',
  startedAt: `2026-12-03T${debut}.000Z`,
  endedAt: fin && `2026-12-03T${fin}.000Z`,
  durationSeconds: null,
  headAngleAvg: null,
  trunkAngleAvg: null,
  causes: null,
});

test('totauxPosture : score pondéré par le temps suivi, pas par le nombre de résumés', () => {
  const totaux = totauxPosture([
    // 300 s suivies à 80 %, puis 30 s suivies à 0 % (personne surtout absente).
    resume({ score: 80, secondsGreen: 240, secondsOrange: 30, secondsRed: 30 }),
    resume({ score: 0, secondsRed: 30, secondsAbsent: 270 }),
  ]);
  assert.equal(totaux.score, 73);
  assert.equal(totaux.total, 600);
  assert.equal(totaux.secondes.absent, 270);
});

test('totauxPosture : pas de score sans temps suivi', () => {
  const totaux = totauxPosture([resume({ secondsIgnored: 100, secondsAbsent: 200 })]);
  assert.equal(totaux.score, null);
  assert.equal(totaux.total, 300);
});

test('fusionnerAlertes : la fin remplace le début, jamais l’inverse', () => {
  const debut = alerte('a', '10:01:00');
  const finie = alerte('a', '10:01:00', '10:03:00');
  assert.equal(fusionnerAlertes([debut], [finie])[0].endedAt, finie.endedAt);
  // Début reçu en retard (relu à la reconnexion) : l'alerte reste finie.
  assert.equal(fusionnerAlertes([finie], [debut])[0].endedAt, finie.endedAt);
});

test('fusionnerAlertes : la plus récente en premier, sans doublon', () => {
  const liste = fusionnerAlertes(
    [alerte('a', '10:01:00'), alerte('b', '10:20:00')],
    [alerte('b', '10:20:00')],
  );
  assert.deepEqual(
    liste.map((a) => a.id),
    ['b', 'a'],
  );
});

test('dureeLisible', () => {
  assert.equal(dureeLisible(45), 'moins d’une minute');
  assert.equal(dureeLisible(25 * 60), '25 min');
  assert.equal(dureeLisible(65 * 60), '1 h 05 min');
  assert.equal(dureeLisible(120 * 60), '2 h');
});
