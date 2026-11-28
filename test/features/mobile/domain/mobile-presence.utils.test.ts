import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import {
  agoWords,
  durationWords,
  gpsLevel,
  groupByRoom,
  headcount,
  headline,
  homeMinutes,
  homeSegments,
  hourTicks,
  placeOf,
  presenceEvents,
  presenceNow,
  segmentBars,
  sinceWords,
  timelineSummary,
} from '@/features/mobile/domain/mobile-presence.utils';

const MIN = 60_000;
const HOUR = 60 * MIN;
const person = (id: string, state: string, extra: Partial<HAState> = {}): HAState => ({
  entity_id: `person.${id}`,
  state,
  attributes: { friendly_name: id[0].toUpperCase() + id.slice(1) },
  ...extra,
});
const states = (...list: HAState[]): Record<string, HAState> =>
  Object.fromEntries(list.map((s) => [s.entity_id, s]));

test('a state becomes home, away, a named zone or unknown', () => {
  assert.deepEqual(placeOf('home'), { place: 'home', label: 'Home' });
  assert.deepEqual(placeOf('not_home'), { place: 'away', label: 'Away' });
  assert.deepEqual(placeOf('work_place'), { place: 'zone', label: 'Work place' });
  assert.equal(placeOf('unavailable').place, 'unknown');
  assert.equal(placeOf('unknown').place, 'unknown');
  assert.equal(placeOf('').place, 'unknown');
});

test('an unavailable person is unknown, never counted as away', () => {
  const s = states(
    person('anna', 'home'),
    person('ben', 'unavailable'),
    person('cleo', 'not_home'),
    person('dan', 'Work'),
  );
  const people = presenceNow(s, ['person.anna', 'person.ben', 'person.cleo', 'person.dan']);
  assert.deepEqual(headcount(people), { home: 1, away: 2, unknown: 1, total: 4 });
  assert.equal(headline(headcount(people)), '1 of 4 home (1 unknown)');
});

test('a listed person Home Assistant does not know is shown as unknown, in the order picked', () => {
  const people = presenceNow(states(person('anna', 'home')), ['person.ghost', 'person.anna']);
  assert.deepEqual(
    people.map((p) => [p.entity, p.place]),
    [
      ['person.ghost', 'unknown'],
      ['person.anna', 'home'],
    ],
  );
  assert.equal(people[0].name, 'ghost');
});

test('the headline reads naturally for each case', () => {
  assert.equal(headline({ home: 0, away: 0, unknown: 0, total: 0 }), 'Nobody to show');
  assert.equal(headline({ home: 3, away: 0, unknown: 0, total: 3 }), 'Everyone is home');
  assert.equal(headline({ home: 1, away: 0, unknown: 0, total: 1 }), 'Home');
  assert.equal(headline({ home: 0, away: 2, unknown: 0, total: 2 }), 'Nobody home');
  assert.equal(headline({ home: 0, away: 0, unknown: 2, total: 2 }), 'Nobody can be located');
});

test('gps is read only when it is a real position', () => {
  const ok = presenceNow(
    states(
      person('anna', 'not_home', {
        attributes: { friendly_name: 'Anna', latitude: 44.4, longitude: 26.1, gps_accuracy: 12 },
      }),
    ),
    ['person.anna'],
  )[0];
  assert.deepEqual(ok.gps, { latitude: 44.4, longitude: 26.1, accuracy: 12 });
  const bad = presenceNow(
    states(
      person('ben', 'home', { attributes: { friendly_name: 'Ben', latitude: 91, longitude: 26 } }),
    ),
    ['person.ben'],
  )[0];
  assert.equal(bad.gps, undefined);
  assert.equal(gpsLevel(12), 3);
  assert.equal(gpsLevel(80), 2);
  assert.equal(gpsLevel(500), 1);
  assert.equal(gpsLevel(undefined), 0);
  assert.equal(gpsLevel(-5), 0);
});

test('people at home are grouped under the room the resolver found, the rest by where they are', () => {
  const s = states(
    person('anna', 'home'),
    person('ben', 'home'),
    person('cleo', 'not_home'),
    person('dan', 'unavailable'),
    person('eli', 'home'),
  );
  const people = presenceNow(s, [
    'person.anna',
    'person.ben',
    'person.cleo',
    'person.dan',
    'person.eli',
  ]);
  const g = groupByRoom(people, [
    { entity: 'person.anna', roomId: 'r1', roomName: 'Kitchen' },
    { entity: 'person.ben', roomId: 'r1', roomName: 'Kitchen' },
    { entity: 'person.eli' },
  ]);
  assert.deepEqual(
    g.rooms.map((r) => [r.name, r.people.map((p) => p.name)]),
    [['Kitchen', ['Anna', 'Ben']]],
  );
  assert.deepEqual(
    g.somewhere.map((p) => p.name),
    ['Eli'],
  );
  assert.deepEqual(
    g.away.map((p) => p.name),
    ['Cleo'],
  );
  assert.deepEqual(
    g.unknown.map((p) => p.name),
    ['Dan'],
  );
});

test('durations and ago words', () => {
  assert.equal(durationWords(10_000), 'under a minute');
  assert.equal(durationWords(12 * MIN), '12 min');
  assert.equal(durationWords(2 * HOUR + 10 * MIN), '2 h 10 min');
  assert.equal(durationWords(3 * 24 * HOUR), '3 days');
  assert.equal(durationWords(24 * HOUR), '1 day');
  const now = 100 * HOUR;
  assert.equal(agoWords(now - 20_000, now), 'just now');
  assert.equal(agoWords(now - 12 * MIN, now), '12 min ago');
  assert.equal(agoWords(now - 5 * HOUR, now), '5 h ago');
  assert.equal(agoWords(now - 30 * HOUR, now), 'yesterday');
  assert.equal(agoWords(now - 80 * HOUR, now), '3 days ago');
  assert.equal(agoWords(now + MIN, now), 'just now');
});

test('since words name the place, and stay silent without a time or for unknown', () => {
  const now = 10 * HOUR;
  assert.equal(
    sinceWords({ place: 'home', label: 'Home', since: now - 2 * HOUR }, now),
    'Home for 2 h',
  );
  assert.equal(
    sinceWords({ place: 'zone', label: 'Work', since: now - 40 * MIN }, now),
    'At Work for 40 min',
  );
  assert.equal(sinceWords({ place: 'away', label: 'Away' }, now), '');
  assert.equal(sinceWords({ place: 'unknown', label: 'Unknown', since: 0 }, now), '');
});

test('segments cover the whole window, merge neighbours and mark time before the first state as no data', () => {
  const from = 0;
  const to = 24 * HOUR;
  const segs = homeSegments(
    [
      { t: 2 * HOUR, s: 'home' },
      { t: 5 * HOUR, s: 'home' },
      { t: 8 * HOUR, s: 'not_home' },
      { t: 18 * HOUR, s: 'home' },
    ],
    from,
    to,
  );
  assert.deepEqual(
    segs.map((s) => [s.place, s.start / HOUR, s.end / HOUR]),
    [
      ['unknown', 0, 2],
      ['home', 2, 8],
      ['away', 8, 18],
      ['home', 18, 24],
    ],
  );
  assert.equal(segs[0].label, 'No data');
  assert.equal(
    segs.reduce((n, s) => n + (s.end - s.start), 0),
    to - from,
  );
  assert.equal(homeMinutes(segs), (6 + 6) * 60);
});

test('a state older than the window is clipped to it, and changes out of order still work', () => {
  const segs = homeSegments(
    [
      { t: 10 * HOUR, s: 'not_home' },
      { t: -5 * HOUR, s: 'home' },
    ],
    0,
    12 * HOUR,
  );
  assert.deepEqual(
    segs.map((s) => [s.place, s.start / HOUR, s.end / HOUR]),
    [
      ['home', 0, 10],
      ['away', 10, 12],
    ],
  );
});

test('a zone is its own segment and unavailable counts as unknown, not away', () => {
  const segs = homeSegments(
    [
      { t: 0, s: 'home' },
      { t: 4 * HOUR, s: 'Work' },
      { t: 6 * HOUR, s: 'unavailable' },
      { t: 7 * HOUR, s: 'not_home' },
    ],
    0,
    8 * HOUR,
  );
  assert.deepEqual(
    segs.map((s) => [s.place, s.label]),
    [
      ['home', 'Home'],
      ['zone', 'Work'],
      ['unknown', 'Unknown'],
      ['away', 'Away'],
    ],
  );
});

test('an empty or backwards window has no segments; no changes at all is one unknown stretch', () => {
  assert.deepEqual(homeSegments([], 5, 5), []);
  assert.deepEqual(homeSegments([], 10, 5), []);
  assert.deepEqual(
    homeSegments([], 0, HOUR).map((s) => s.place),
    ['unknown'],
  );
});

test('bars are fractions that add up to one', () => {
  const segs = homeSegments(
    [
      { t: 0, s: 'home' },
      { t: 6 * HOUR, s: 'not_home' },
    ],
    0,
    24 * HOUR,
  );
  const bars = segmentBars(segs, 0, 24 * HOUR);
  assert.deepEqual(
    bars.map((b) => [b.x, b.w]),
    [
      [0, 0.25],
      [0.25, 0.75],
    ],
  );
});

test('the timeline sentence says how long at home and the state now', () => {
  const segs = homeSegments(
    [
      { t: 0, s: 'home' },
      { t: 6 * HOUR, s: 'not_home' },
    ],
    0,
    24 * HOUR,
  );
  assert.equal(timelineSummary('Anna', segs, 24), 'Anna: home 6 h of the last 24 hours, now away.');
  assert.equal(timelineSummary('Ben', [], 24), 'Ben: no history for the last 24 hours.');
});

test('hour ticks land on local multiples of the step, inside the window', () => {
  const from = new Date(2026, 10, 28, 3, 30).getTime();
  const to = new Date(2026, 10, 29, 3, 30).getTime();
  const ticks = hourTicks(from, to, 6);
  assert.deepEqual(
    ticks.map((t) => t.label),
    ['06', '12', '18', '00'],
  );
  assert.ok(ticks.every((t) => t.x > 0 && t.x < 1));
});

test('the feed lists arrivals and departures newest first and ignores signal loss', () => {
  const h = {
    'person.anna': [
      { t: 0, s: 'not_home' },
      { t: 3 * HOUR, s: 'home' },
      { t: 9 * HOUR, s: 'not_home' },
    ],
    'person.ben': [
      { t: 0, s: 'home' },
      { t: 2 * HOUR, s: 'unavailable' },
      { t: 4 * HOUR, s: 'home' },
      { t: 6 * HOUR, s: 'Work' },
    ],
  };
  const ev = presenceEvents(h, { 'person.anna': 'Anna', 'person.ben': 'Ben' });
  assert.deepEqual(
    ev.map((e) => [e.text, e.at / HOUR]),
    [
      ['Anna left home', 9],
      ['Ben arrived at Work', 6],
      ['Anna arrived home', 3],
    ],
  );
});

test('the first state in the window is a baseline, not an arrival', () => {
  assert.deepEqual(
    presenceEvents({ 'person.anna': [{ t: 0, s: 'home' }] }, { 'person.anna': 'Anna' }),
    [],
  );
});

test('leaving a zone for away is a departure from that zone, and the feed is capped', () => {
  const ev = presenceEvents(
    {
      'person.ben': [
        { t: 0, s: 'Work' },
        { t: HOUR, s: 'not_home' },
      ],
    },
    { 'person.ben': 'Ben' },
  );
  assert.equal(ev[0].text, 'Ben left Work');
  const many = Array.from({ length: 10 }, (_, i) => ({
    t: i * HOUR,
    s: i % 2 ? 'home' : 'not_home',
  }));
  assert.equal(presenceEvents({ 'person.anna': many }, {}, 3).length, 3);
});
