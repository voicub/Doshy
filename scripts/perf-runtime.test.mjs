// Pure parts of the runtime benchmark (scripts/perf/runtime-*.mjs): counters, request families, CPU profile self time, the fake Home Assistant list.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { delta, requestFamily, selfTimes, top } from './perf/runtime-measure.mjs';
import { makeHa } from './perf/runtime-fixture-ha.mjs';

test('delta subtracts nested counters', () => {
  const a = { commits: { dom: 2 }, gl: { calls: 10 } };
  const b = { commits: { dom: 5, scene: 1 }, gl: { calls: 40 } };
  assert.deepEqual(delta(a, b), { commits: { dom: 3, scene: 1 }, gl: { calls: 30 } });
});

test('top keeps the biggest counts and drops zeros', () => {
  assert.deepEqual(top({ a: 1, b: 9, c: 0, d: 4 }, 2), [
    ['b', 9],
    ['d', 4],
  ]);
});

test('requestFamily collapses ids', () => {
  assert.equal(
    requestFamily('http://x/api/db/dashboards/7/plan?since=3'),
    '/api/db/dashboards/:n/plan',
  );
  assert.equal(
    requestFamily('http://x/api/db/resources/0123456789abcdef0123'),
    '/api/db/resources/:h',
  );
});

test('selfTimes adds up the samples of a function', () => {
  const profile = {
    nodes: [
      { id: 1, callFrame: { functionName: 'a', url: 'http://x/f.js', lineNumber: 0 } },
      { id: 2, callFrame: { functionName: 'b', url: '', lineNumber: 0 } },
    ],
    samples: [1, 2, 1],
    timeDeltas: [1000, 500, 2000],
  };
  assert.deepEqual(selfTimes(profile), [
    { name: 'a f.js:1', ms: 3 },
    { name: 'b (native)', ms: 0.5 },
  ]);
});

test('the fake home is repeatable, as big as asked, and quiet without churn', () => {
  const plan = JSON.stringify({
    items: [{ entity: 'light.desk' }, { entity: 'sensor.office_temperature' }],
  });
  const a = makeHa({ planJson: plan, filler: 40, churn: 0, seed: 3, now: 0 });
  const b = makeHa({ planJson: plan, filler: 40, churn: 0, seed: 3, now: 0 });
  assert.equal(a.size, a.linked.length + 40);
  assert.ok(a.linked.includes('light.desk') && a.linked.includes('sun.sun'));
  assert.equal(a.poll().body, b.poll().body);
  assert.equal(a.poll().etag, a.poll().etag);
  const busy = makeHa({ planJson: plan, filler: 40, churn: 3, seed: 3, now: 0 });
  assert.notEqual(busy.poll().etag, busy.poll().etag);
});
