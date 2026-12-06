// What one open Doshy tab asks of the server, for scripts/perf/server-bench.mjs. Measured from a real headless Chrome tab against a production
// build (docs/performance-server.md, "Traffic of one tab"): a boot burst, then a steady poll set; `active` tabs also edit, toggle and open history views.
import { sleep } from './bench-stats.mjs';

const DAY = 86_400_000;

/** Ids the fake Home Assistant knows, taken from the server's own states reply: numeric sensors for the history routes, a light and a cover for service calls. */
export async function discover(client) {
  const r = await client.call('/api/ha/states', { label: 'discover' });
  const all = r.status === 200 ? JSON.parse(r.text) : [];
  const numeric = all
    .filter(
      (s) =>
        s.entity_id.startsWith('sensor.') &&
        s.attributes?.unit_of_measurement &&
        Number.isFinite(Number(s.state)),
    )
    .map((s) => s.entity_id);
  return {
    sensors: numeric.slice(0, 40),
    light: all.find((s) => s.entity_id.startsWith('light.'))?.entity_id ?? 'light.none',
    count: all.length,
  };
}

const jitter = (ms) => ms * (0.85 + Math.random() * 0.3);

/** Runs `fn` every `everyMs` (jittered, so browsers do not march in step) until `stop.stopped`. */
async function every(stop, everyMs, fn, firstMs = jitter(everyMs)) {
  await sleep(firstMs);
  while (!stop.stopped) {
    await fn();
    await sleep(jitter(everyMs));
  }
}

/** The burst a page load makes (the 23 settings reads are what a boot did when this profile was measured; `bootSettings` sets the count). */
export async function boot(c, { bootSettings = 23 } = {}) {
  const now = Date.now();
  const day = `start=${now - DAY}&end=${now + 7 * DAY}`;
  await Promise.all([
    ...Array.from({ length: bootSettings }, () => c.call('/api/db/settings')),
    c.call('/api/db/dashboards', { etag: true }),
    c.call('/api/db/resources?kind=piece&inline=1'),
    c.call('/api/advisor/settings'),
    c.call('/api/ha/calendar/list'),
    c.call('/api/ha/areas'),
    c.call('/api/ha/registry'),
    c.call('/api/ha/notifications'),
    c.call('/api/db/events?' + day, { label: 'GET /api/db/events' }),
    c.call('/api/ha/states', { etag: true }),
  ]);
  const plan = await c.call('/api/db/dashboards/1/plan');
  return plan.status === 200 ? JSON.parse(plan.text) : null;
}

/** One tab until `stop.stopped`: boot, then the steady polls; an `active` tab also edits the plan, toggles a light and opens history views. */
export async function runBrowser(c, ids, stop, { active = false, bootSettings = 23 } = {}) {
  const loaded = await boot(c, { bootSettings });
  let rev = loaded?.rev ?? 0;
  const tasks = [
    every(stop, 3000, () => c.call('/api/ha/states', { etag: true }), 3000),
    every(stop, 15_000, () => c.call('/api/db/dashboards', { etag: true })),
    every(stop, 30_000, () => c.call('/api/ha/notifications')),
  ];
  if (active && loaded?.plan) {
    let plan = loaded.plan;
    tasks.push(
      every(stop, 20_000, async () => {
        const items = plan.items ?? [];
        if (items[0])
          plan = {
            ...plan,
            items: [{ ...items[0], x: +(items[0].x + 0.01).toFixed(2) }, ...items.slice(1)],
          };
        const r = await c.call('/api/db/dashboards/1/plan', {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ plan, baseRev: rev, format: loaded.format }),
          label: 'PUT /api/db/dashboards/:id/plan',
        });
        if (r.status === 200) rev = JSON.parse(r.text).rev;
        else if (r.status === 409) rev = JSON.parse(r.text).server?.rev ?? rev;
      }),
      every(stop, 30_000, () =>
        c.call('/api/db/settings', {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ settings: { 'housey-bench': { n: Math.random() } } }),
          label: 'PUT /api/db/settings',
        }),
      ),
      every(stop, 15_000, () =>
        c.call('/api/ha/service', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ domain: 'light', service: 'toggle', entity_id: ids.light }),
          label: 'POST /api/ha/service',
        }),
      ),
      every(stop, 60_000, async () => {
        const to = Date.now();
        const q = ids.sensors.slice(0, 6).join(',');
        await c.call(`/api/ha/series?entities=${q}&from=${to - DAY}&to=${to}&points=240`, {
          label: 'GET /api/ha/series 24h',
        });
        await c.call(`/api/ha/logbook?entities=${q}&from=${to - DAY}&to=${to}`, {
          label: 'GET /api/ha/logbook 24h',
        });
      }),
      every(stop, 120_000, () =>
        c.call(`/api/ha/history/replay?entities=${ids.sensors.slice(0, 20).join(',')}&hours=24`, {
          label: 'GET /api/ha/history/replay 24h',
        }),
      ),
    );
  }
  await Promise.all(tasks);
}
