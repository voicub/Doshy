import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'vitest';
import { FakeHomeScope } from '@test/core/services/home-assistant/home-scope.fake';
import { bindHomeScope } from '@/core/services/home-assistant/ha-home.utils';
import { NetError } from '@/core/services/db/db-http.utils';
import { PlansHttpRepository } from '@/features/plans/data/plans.http.repository';
import { HaStatesHttpRepository } from '@/features/devices/data/ha-states.http.repository';
import {
  currentStaleAt,
  currentStaleSlow,
  noteStaleAnswer,
  offlineNote,
  subscribeStale,
  timeAgo,
} from '@/features/offline/domain/offline-status.utils';
import { CACHED_AT_HEADER, STALE_HEADER } from '@/core/services/http/stale-answer.utils';

beforeEach(() => bindHomeScope(new FakeHomeScope(null)));
afterEach(() => bindHomeScope(null));

const MIN = 60_000;
const NOW = 1_800_000_000_000;

test('timeAgo grows from minutes to hours to days, and never goes negative', () => {
  assert.equal(
    timeAgo(NOW - 5_000, NOW),
    timeAgo(NOW + 5_000, NOW),
    'a clock a little ahead reads like now',
  );
  assert.equal(timeAgo(NOW - 12 * MIN, NOW), '12 min ago');
  assert.equal(timeAgo(NOW - 3 * 60 * MIN - 1, NOW), '3 h ago');
  assert.equal(timeAgo(NOW - 2 * 24 * 60 * MIN, NOW), '2 days ago');
  assert.notEqual(timeAgo(NOW - MIN, NOW), timeAgo(NOW - 2 * MIN, NOW));
});

test('the chip is absent while everything is live and says how old the data is otherwise', () => {
  const live = { online: true, haError: null, staleAt: null, lastLiveAt: NOW - MIN };
  assert.equal(offlineNote(live, NOW), null);
  for (const down of [
    { online: false },
    { haError: 'Home Assistant HTTP 502' },
    { staleAt: NOW - 12 * MIN },
  ]) {
    const note = offlineNote({ ...live, ...down }, NOW);
    assert.ok(note, JSON.stringify(down));
  }
  const stale = offlineNote({ ...live, staleAt: NOW - 12 * MIN }, NOW);
  assert.ok(
    stale?.includes(timeAgo(NOW - 12 * MIN, NOW)),
    'a stored copy is dated by when it was stored, not by the last poll',
  );
  const failing = offlineNote({ ...live, haError: 'x' }, NOW);
  assert.ok(
    failing?.includes(timeAgo(NOW - MIN, NOW)),
    'a failing poll is dated by the last good one',
  );
  const never = offlineNote({ online: false, haError: 'x', staleAt: null, lastLiveAt: 0 }, NOW);
  assert.ok(never && !never.includes('ago'), 'no data yet: no made-up age');
});

test('a slow Home Assistant is told apart from being offline', () => {
  const slow = { online: true, haError: null, staleAt: NOW - 3 * MIN, slow: true, lastLiveAt: 0 };
  assert.equal(
    offlineNote(slow, NOW),
    'Home Assistant is slow: showing the last known state (3 min ago)',
  );
  assert.ok(offlineNote({ ...slow, online: false }, NOW)?.startsWith('Offline: '), 'no network');
  assert.ok(
    offlineNote({ ...slow, slow: false }, NOW)?.startsWith('Offline: '),
    "the worker's copy keeps its wording",
  );
  assert.equal(
    offlineNote({ ...slow, online: false, staleAt: null }, NOW),
    'Offline: no live data yet',
  );
});

test('the stale header of the server reaches the chip, and a fresh answer clears it', async () => {
  const list = [{ entity_id: 'light.a', state: 'on', attributes: {} }];
  const slow: typeof fetch = async () =>
    Response.json(list, { headers: { 'x-doshy-ha-stale-at': '1700000000000', etag: '"h1"' } });
  await new HaStatesHttpRepository().fetchStates(slow);
  assert.equal(currentStaleAt(), 1_700_000_000_000);
  assert.equal(currentStaleSlow(), true);
  const fresh: typeof fetch = async () => Response.json(list, { headers: { etag: '"h2"' } });
  await new HaStatesHttpRepository().fetchStates(fresh);
  assert.equal(currentStaleAt(), null);
  assert.equal(currentStaleSlow(), false);
});

test("the worker's replay of a stale-at header is 'offline', not 'slow'", async () => {
  const list = [{ entity_id: 'light.a', state: 'on', attributes: {} }];
  const replay: typeof fetch = async () =>
    Response.json(list, {
      headers: {
        [STALE_HEADER]: 'stale',
        [CACHED_AT_HEADER]: '1700000000000',
        'x-doshy-ha-stale-at': '1699999999000',
        etag: '"w1"',
      },
    });
  await new HaStatesHttpRepository().fetchStates(replay);
  assert.equal(currentStaleAt(), 1_700_000_000_000);
  assert.equal(currentStaleSlow(), false);
  noteStaleAnswer(null);
});

test("a states answer from the worker's cache is shown, flagged; the next live answer clears the flag", async () => {
  const seen: (number | null)[] = [];
  const off = subscribeStale(() => seen.push(currentStaleAt()));
  const list = [{ entity_id: 'light.a', state: 'on', attributes: {} }];
  const stale: typeof fetch = async () =>
    Response.json(list, {
      headers: { [STALE_HEADER]: 'stale', [CACHED_AT_HEADER]: '1700000000000', etag: '"s1"' },
    });
  assert.deepEqual(await new HaStatesHttpRepository().fetchStates(stale), list);
  assert.equal(currentStaleAt(), 1_700_000_000_000);
  const live: typeof fetch = async () => Response.json(list, { headers: { etag: '"s2"' } });
  await new HaStatesHttpRepository().fetchStates(live);
  assert.equal(currentStaleAt(), null);
  off();
  noteStaleAnswer(5);
  noteStaleAnswer(null);
  assert.deepEqual(
    seen,
    [1_700_000_000_000, null],
    'listeners hear changes, and stop after unsubscribing',
  );
});

test("a plan the worker answered from its cache counts as 'server unreachable', so it can never replace a newer saved revision", async () => {
  const real = globalThis.fetch;
  const body = JSON.stringify({ rev: 3, updatedAt: 1, format: 1, plan: {} });
  try {
    globalThis.fetch = async () =>
      new Response(body, {
        headers: {
          'content-type': 'application/json',
          [STALE_HEADER]: 'stale',
          [CACHED_AT_HEADER]: '1700000000000',
        },
      });
    await assert.rejects(new PlansHttpRepository().fetchPlan(1), NetError);
    globalThis.fetch = async () =>
      new Response(body, { headers: { 'content-type': 'application/json' } });
    assert.equal((await new PlansHttpRepository().fetchPlan(1)).rev, 3);
  } finally {
    globalThis.fetch = real;
  }
});
