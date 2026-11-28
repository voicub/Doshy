import assert from 'node:assert/strict';
import { test } from 'vitest';
import {
  cardSummary,
  shortcutTargets,
  toggled,
} from '@/features/mobile/domain/mobile-config-text.utils';

test('a card row says what the card shows', () => {
  assert.equal(
    cardSummary({ kind: 'lights' }),
    'Shows all your lights',
    'nothing picked = everything of its kind',
  );
  assert.equal(cardSummary({ kind: 'lights', entities: ['light.a'] }), '1 device');
  assert.equal(cardSummary({ kind: 'lights', entities: ['light.a', 'light.b'] }), '2 devices');
  assert.equal(cardSummary({ kind: 'rooms', roomIds: ['r1', 'r2', 'r3'] }), '3 rooms');
  assert.equal(cardSummary({ kind: 'shortcuts', roomIds: ['home'] }), '1 button');
  assert.equal(
    cardSummary({ kind: 'shortcuts' }),
    'Nothing picked yet',
    "a kind with no 'all' default says it is empty",
  );
  assert.equal(cardSummary({ kind: 'energy' }), 'Energy');
  assert.equal(
    cardSummary({ kind: 'note', options: { text: 'Wi-Fi: hunter2' } }),
    'Wi-Fi: hunter2',
  );
  assert.equal(cardSummary({ kind: 'note' }), 'Empty note');
  assert.equal(cardSummary({ kind: 'embed' }), 'Pick a dashboard to show');
  assert.equal(
    cardSummary({ kind: 'embed', options: { dashboard: 4, tab: '' } }),
    'Shows another dashboard',
  );
  assert.equal(cardSummary({ kind: 'graph', entities: ['sensor.a', 'sensor.b'] }), '2 devices');
  assert.equal(cardSummary({ kind: 'clock' }), 'Clock');
});

test('ticking keeps the order you ticked in', () => {
  assert.deepEqual(toggled(['a', 'b'], 'c'), ['a', 'b', 'c']);
  assert.deepEqual(toggled(['a', 'b', 'c'], 'b'), ['a', 'c']);
});

test('shortcut targets: others but not itself, rooms, and stale ones stay unticked-able', () => {
  const t = shortcutTargets({
    selfId: 2,
    others: [
      { id: 1, name: 'Lights' },
      { id: 2, name: 'Me' },
    ],
    rooms: [{ id: 'r1', name: 'Kitchen' }],
    chosen: ['home', 'mobile:9', 'room:gone', 'junk', 'room:r1'],
  });
  assert.deepEqual(
    t.map((x) => x.token),
    ['home', 'map', 'mobile:1', 'room:r1', 'mobile:9', 'room:gone'],
  );
  assert.ok(!t.some((x) => x.token === 'mobile:2'), 'a dashboard does not link to itself');
  assert.ok(!t.some((x) => x.token === 'junk'), 'text that is not a shortcut is dropped');
});
