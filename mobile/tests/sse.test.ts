/*
 * Tests du découpage d'un flux Server-Sent Events (direct d'une session sur
 * un Raspberry Pi) : messages complets, morceaux coupés, lignes ignorées.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { decouperSse } from '../src/services/sse.ts';

test('decouperSse : messages complets, dans l’ordre', () => {
  const { messages, reste } = decouperSse(
    'event: status\ndata: {"status":"running"}\n\nevent: ping\ndata: \n\n',
  );
  assert.deepEqual(messages, [
    { event: 'status', data: '{"status":"running"}' },
    // Le ping (toutes les 30 s) a une donnée vide : il montre que la connexion vit.
    { event: 'ping', data: '' },
  ]);
  assert.equal(reste, '');
});

test('decouperSse : un message coupé entre deux morceaux', () => {
  const premier = decouperSse('event: state\ndata: {"col');
  assert.deepEqual(premier.messages, []);
  const second = decouperSse(`${premier.reste}or":"red"}\n\n`);
  assert.deepEqual(second.messages, [{ event: 'state', data: '{"color":"red"}' }]);
});

test('decouperSse : fins de ligne \\r\\n et message sans event', () => {
  const { messages } = decouperSse('data: a\r\ndata: b\r\n\r\n');
  assert.deepEqual(messages, [{ event: 'message', data: 'a\nb' }]);
});
