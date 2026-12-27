#!/usr/bin/env node
// What each page kind asks of the Doshy server, as DATA, for the virtual pages of scripts/perf/ha-traffic-bench.mjs. A pattern is what the REAL browser audit (scripts/perf/ha-browser-audit.mjs) measured:
//   { load: [paths asked once at load, in order], loops: [{ method, path, everyMs, etag }] }  (`etag`: the page sends If-None-Match back, as a browser does)
// `before` is the audit of the 0.10.2 build (HEAD before the Home Assistant traffic work); `after` is derived from the audit of the finished build:
//   node scripts/perf/ha-browser-audit.mjs --app /tmp/prodopt-after --db /tmp/prodopt-owner.db --label after --out /tmp/prodopt-results/after-browser.json
//   node scripts/perf/ha-patterns.mjs derive /tmp/prodopt-results/after-browser.json > /tmp/prodopt-results/after-patterns.json
// and used with `ha-traffic-bench.mjs --patterns /tmp/prodopt-results/after-patterns.json` (or `--patterns after` once that file is pasted into AFTER below).
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** Measured on the HEAD build (see docs/performance-runtime.md, "Home Assistant traffic"). Filled from the browser audit. */
export const BEFORE = {
  main: {
    load: [
      {
        method: 'GET',
        path: '/api/db/settings',
      },
      {
        method: 'GET',
        path: '/api/db/dashboards',
      },
      {
        method: 'GET',
        path: '/api/db/dashboards/1/plan',
      },
      {
        method: 'GET',
        path: '/api/db/resources?kind=piece&inline=1',
      },
      {
        method: 'GET',
        path: '/api/ha/calendar/list',
      },
      {
        method: 'GET',
        path: '/api/ha/registry',
      },
      {
        method: 'GET',
        path: '/api/advisor/settings',
      },
      {
        method: 'GET',
        path: '/api/ha/areas',
      },
      {
        method: 'GET',
        path: '/api/db/resources/carmodel-edc994ad-cdjk2t',
      },
      {
        method: 'GET',
        path: '/api/models/status',
      },
      {
        method: 'GET',
        path: '/api/ha/calendar/events?entity=calendar.family&entity=calendar.work&start=2026-12-27T00%3A00%3A00.000Z&end=2027-01-10T00%3A00%3A00.000Z&fresh=1',
      },
      {
        method: 'GET',
        path: '/api/db/events?start=2026-12-27T00%3A00%3A00.000Z&end=2027-01-10T00%3A00%3A00.000Z',
      },
    ],
    loops: [
      {
        method: 'GET',
        path: '/api/ha/states',
        everyMs: 3000,
        etag: true,
      },
      {
        method: 'GET',
        path: '/api/db/dashboards',
        everyMs: 15000,
        etag: true,
      },
      {
        method: 'GET',
        path: '/api/ha/notifications',
        everyMs: 30000,
        etag: false,
      },
    ],
  },
  'rack-panel': {
    load: [
      {
        method: 'GET',
        path: '/api/db/settings',
      },
      {
        method: 'GET',
        path: '/api/db/dashboards',
      },
      {
        method: 'GET',
        path: '/api/db/dashboards/1/plan',
      },
    ],
    loops: [
      {
        method: 'GET',
        path: '/api/ha/states',
        everyMs: 3000,
        etag: true,
      },
    ],
  },
  mobile: {
    load: [
      {
        method: 'GET',
        path: '/api/db/settings',
      },
      {
        method: 'GET',
        path: '/api/db/dashboards/1/plan',
      },
      {
        method: 'GET',
        path: '/api/ha/weather?entity=weather.forecast_home_2&type=daily',
      },
      {
        method: 'GET',
        path: '/api/db/dashboards',
      },
      {
        method: 'GET',
        path: '/api/ha/areas',
      },
      {
        method: 'GET',
        path: '/api/db/mobile',
      },
      {
        method: 'GET',
        path: '/api/icons/mdi?names=lightbulb,thermostat',
      },
    ],
    loops: [
      {
        method: 'GET',
        path: '/api/ha/states',
        everyMs: 3000,
        etag: true,
      },
      {
        method: 'GET',
        path: '/api/db/mobile/1',
        everyMs: 15100,
        etag: false,
      },
    ],
  },
  wall: {
    load: [
      {
        method: 'GET',
        path: '/api/db/settings',
      },
      {
        method: 'GET',
        path: '/api/db/dashboards',
      },
      {
        method: 'GET',
        path: '/api/db/dashboards/1/plan',
      },
      {
        method: 'PUT',
        path: '/api/db/settings',
      },
      {
        method: 'GET',
        path: '/api/ha/calendar/list',
      },
      {
        method: 'GET',
        path: '/api/ha/calendar/events?entity=calendar.family&entity=calendar.work&start=2026-12-27T00%3A00%3A00.000Z&end=2027-01-10T00%3A00%3A00.000Z',
      },
      {
        method: 'GET',
        path: '/api/db/events?start=2026-12-27T00%3A00%3A00.000Z&end=2027-01-10T00%3A00%3A00.000Z',
      },
    ],
    loops: [
      {
        method: 'GET',
        path: '/api/ha/states',
        everyMs: 3000,
        etag: true,
      },
      {
        method: 'GET',
        path: '/api/db/dashboards',
        everyMs: 15000,
        etag: true,
      },
      {
        method: 'GET',
        path: '/api/ha/notifications',
        everyMs: 30000,
        etag: false,
      },
      {
        method: 'GET',
        path: '/api/ha/history?entities=sensor.house_power_energy%2Csensor.house_power_power&hours=24&points=288',
        everyMs: 69900,
        etag: false,
      },
    ],
  },
  'mobile-kiosk': {
    load: [
      {
        method: 'GET',
        path: '/api/db/settings',
      },
      {
        method: 'GET',
        path: '/api/db/dashboards',
      },
      {
        method: 'GET',
        path: '/api/db/dashboards/1/plan',
      },
      {
        method: 'GET',
        path: '/api/db/mobile/2',
      },
      {
        method: 'GET',
        path: '/api/ha/areas',
      },
      {
        method: 'GET',
        path: '/api/ha/states',
      },
      {
        method: 'GET',
        path: '/api/db/mobile',
      },
      {
        method: 'GET',
        path: '/api/ha/history?entities=sensor.house_power_power&hours=24&points=160',
      },
      {
        method: 'GET',
        path: '/api/ha/history?entities=sensor.house_power_energy_cost&hours=24&points=160',
      },
      {
        method: 'GET',
        path: '/api/ha/history?entities=sensor.house_power_energy&hours=24&points=160',
      },
      {
        method: 'GET',
        path: '/api/ha/history?entities=sensor.office_dehumidifier_power%2Csensor.0x54ef4410008b4cab_power%2Csensor.bathroom_washing_machine_current_power%2Csensor.bathroom_washing_machine_switch_power%2Csensor.house_thermostat_power&hours=24&points=160',
      },
      {
        method: 'GET',
        path: '/api/ha/history?entities=person.alex%2Cperson.kim%2Cperson.robin%2Cperson.sam&hours=24&points=240',
      },
      {
        method: 'GET',
        path: '/api/icons/mdi?names=lightbulb',
      },
    ],
    loops: [
      {
        method: 'GET',
        path: '/api/ha/states',
        everyMs: 3000,
        etag: true,
      },
      {
        method: 'GET',
        path: '/api/db/mobile/2',
        everyMs: 15000,
        etag: false,
      },
    ],
  },
  room: {
    load: [
      {
        method: 'GET',
        path: '/api/db/settings',
      },
      {
        method: 'GET',
        path: '/api/db/dashboards',
      },
      {
        method: 'GET',
        path: '/api/db/dashboards/1/plan',
      },
      {
        method: 'GET',
        path: '/api/db/resources?kind=piece&inline=1',
      },
      {
        method: 'GET',
        path: '/api/ha/areas',
      },
      {
        method: 'GET',
        path: '/api/db/resources/carmodel-edc994ad-cdjk2t',
      },
    ],
    loops: [
      {
        method: 'GET',
        path: '/api/ha/states',
        everyMs: 3000,
        etag: true,
      },
    ],
  },
  '3d': {
    load: [
      {
        method: 'GET',
        path: '/api/db/settings',
      },
      {
        method: 'GET',
        path: '/api/db/dashboards',
      },
      {
        method: 'GET',
        path: '/api/db/dashboards/1/plan',
      },
    ],
    loops: [
      {
        method: 'GET',
        path: '/api/ha/states',
        everyMs: 3000,
        etag: true,
      },
    ],
  },
  rack: {
    load: [
      {
        method: 'GET',
        path: '/api/db/settings',
      },
      {
        method: 'GET',
        path: '/api/db/dashboards',
      },
      {
        method: 'GET',
        path: '/api/db/dashboards/1/plan',
      },
      {
        method: 'GET',
        path: '/api/db/resources?kind=piece&inline=1',
      },
      {
        method: 'GET',
        path: '/api/ha/areas',
      },
      {
        method: 'GET',
        path: '/api/db/resources/carmodel-edc994ad-cdjk2t',
      },
    ],
    loops: [
      {
        method: 'GET',
        path: '/api/ha/states',
        everyMs: 3000,
        etag: true,
      },
    ],
  },
};
/** Measured on the finished build; null until the audit of that build has been run and pasted. */
export const AFTER = null;

/** `before`, `after` or the path of a JSON file made by `derive`. */
export function loadPatterns(spec) {
  if (spec === 'before') return BEFORE;
  if (spec === 'after') {
    if (!AFTER)
      throw new Error(
        'no `after` table yet: derive one from the audit of the finished build (see the top of this file) and pass the JSON file',
      );
    return AFTER;
  }
  return JSON.parse(readFileSync(spec, 'utf8'));
}

/** A route asked fewer times than this in the steady window is a load straggler (a slow machine finishes loading late), not a poll. */
const MIN_POLLS = 3;

/** The pattern of every audited page kind: load (the /api requests of its first 15 s plus late one-off loads, once) and one loop per route that kept being asked, at its mean interval over the steady window. */
export function derivePatterns(report, { mean = false } = {}) {
  const out = {};
  for (const page of report.pages) {
    const windowMs = page.steady.windowS * 1000;
    const polls = page.steady.routes.filter((r) => r.count >= MIN_POLLS);
    const late = page.steady.routes.filter((r) => r.count < MIN_POLLS);
    const seen = new Set();
    const load = [
      ...page.load.requests.filter((r) => r.path.startsWith('/api/')),
      ...late.map((r) => ({ method: r.route.split(' ')[0], path: r.example })),
    ]
      .map((r) => ({ method: r.method, path: r.example ?? r.path }))
      .filter((r) => !seen.has(`${r.method} ${r.path}`) && seen.add(`${r.method} ${r.path}`));
    out[page.kind] = {
      load,
      loops: polls.map((r) => ({
        method: r.route.split(' ')[0],
        path: r.example,
        // the median gap is robust to a slow machine bunching requests; the mean over the window is the fallback
        everyMs:
          r.medianGapS && !mean ? Math.round(r.medianGapS * 1000) : Math.round(windowMs / r.count),
        etag: r.conditional > r.count / 2,
      })),
    };
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [cmd, file, flag] = process.argv.slice(2);
  if (cmd !== 'derive' || !file) {
    console.error(
      'usage: ha-patterns.mjs derive <audit.json> [--mean]  (--mean: window / count, right for jittered timers; the median is right for fixed timers on a loaded machine)',
    );
    process.exit(2);
  }
  console.log(
    JSON.stringify(
      derivePatterns(JSON.parse(readFileSync(file, 'utf8')), { mean: flag === '--mean' }),
      null,
      1,
    ),
  );
}
