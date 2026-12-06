// A repeatable Home Assistant for the runtime benchmark, served INSIDE the browser tab (CDP Fetch interception of /api/ha/states): no real Home Assistant is ever called,
// and the server needs no HA_URL. The list holds every entity the plan links, plus filler entities so the list is as big as a real home's (merging and scanning 1200 entities
// is part of what the dashboard does every poll), and `churn` entities change value on every poll the way sensors do.
const LINKED =
  /"((?:light|switch|sensor|binary_sensor|climate|cover|media_player|fan|camera|person|vacuum|lock|weather|sun|input_boolean|humidifier|device_tracker|select|update)\.[a-z0-9_]+)"/g;

/** Small deterministic generator, so two runs see the same home. */
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const iso = (ms) => new Date(ms).toISOString();

function stateFor(id, rand, nowMs) {
  const [domain, name] = id.split('.');
  const base = {
    entity_id: id,
    attributes: { friendly_name: name.replace(/_/g, ' ') },
    last_changed: iso(nowMs - 3_600_000),
    last_updated: iso(nowMs - 60_000),
  };
  switch (domain) {
    case 'light':
    case 'switch':
    case 'fan':
    case 'input_boolean':
      return {
        ...base,
        state: rand() < 0.45 ? 'on' : 'off',
        attributes: { ...base.attributes, brightness: 180 },
      };
    case 'binary_sensor':
      return {
        ...base,
        state: rand() < 0.2 ? 'on' : 'off',
        attributes: { ...base.attributes, device_class: name.includes('door') ? 'door' : 'motion' },
      };
    case 'cover':
      return {
        ...base,
        state: rand() < 0.5 ? 'open' : 'closed',
        attributes: { ...base.attributes, current_position: 40 },
      };
    case 'climate':
      return {
        ...base,
        state: 'heat',
        attributes: {
          ...base.attributes,
          current_temperature: 21.4,
          temperature: 22,
          hvac_action: 'heating',
        },
      };
    case 'media_player':
      return {
        ...base,
        state: rand() < 0.3 ? 'playing' : 'idle',
        attributes: { ...base.attributes, media_title: 'Track' },
      };
    case 'person':
      return { ...base, state: 'home', attributes: { ...base.attributes } };
    case 'sun':
      return {
        ...base,
        state: 'above_horizon',
        attributes: { ...base.attributes, elevation: 48.2, azimuth: 190.5 },
      };
    case 'weather':
      return {
        ...base,
        state: 'partlycloudy',
        attributes: {
          ...base.attributes,
          temperature: 18.5,
          humidity: 55,
          wind_speed: 12,
          cloud_coverage: 40,
        },
      };
    case 'sensor': {
      const unit = /temp/.test(name)
        ? '\u00b0C'
        : /humid/.test(name)
          ? '%'
          : /power|watt|load/.test(name)
            ? 'W'
            : /energy|kwh/.test(name)
              ? 'kWh'
              : '';
      const device_class = /temp/.test(name)
        ? 'temperature'
        : /humid/.test(name)
          ? 'humidity'
          : /power|watt|load/.test(name)
            ? 'power'
            : undefined;
      const value =
        unit === '\u00b0C'
          ? 18 + rand() * 6
          : unit === '%'
            ? 40 + rand() * 20
            : unit === 'W'
              ? Math.round(rand() * 300)
              : Math.round(rand() * 1000) / 10;
      return {
        ...base,
        state: String(Math.round(value * 10) / 10),
        attributes: { ...base.attributes, unit_of_measurement: unit || undefined, device_class },
      };
    }
    default:
      return { ...base, state: 'unknown' };
  }
}

/**
 * `makeHa({ planJson, filler, churn, seed, now })` returns `{ list(), poll() }`: `poll()` mutates `churn` entities (a new value and `last_changed`) and returns `{ body, etag }`
 * for the next /api/ha/states answer; with churn 0 the etag never changes, so the page gets the same 304 a quiet real home would give.
 */
export function makeHa({ planJson, filler = 1100, churn = 6, seed = 7, now = Date.now() }) {
  const rand = rng(seed);
  const ids = [...new Set([...planJson.matchAll(LINKED)].map((m) => m[1]))];
  if (!ids.includes('sun.sun')) ids.push('sun.sun');
  const states = new Map(ids.map((id) => [id, stateFor(id, rand, now)]));
  for (let i = 0; i < filler; i++) {
    const kind = ['sensor', 'binary_sensor', 'switch', 'light'][i % 4];
    const id = `${kind}.filler_${kind}_${i}`;
    states.set(id, stateFor(id, rand, now));
  }
  // what changes on a poll: half the time a sensor the plan links (a reading the rooms and devices show), otherwise one of the filler sensors nobody on the plan reads
  const linkedMovers = ids.filter((id) => id.startsWith('sensor.')).map((id) => states.get(id));
  const fillerMovers = [...states.values()].filter((s) => s.entity_id.startsWith('sensor.filler_'));
  const pickMover = () => {
    const pool = linkedMovers.length && rand() < 0.5 ? linkedMovers : fillerMovers;
    return pool[Math.floor(rand() * pool.length)];
  };
  let version = 1;
  let body = JSON.stringify([...states.values()]);
  let clock = now;
  return {
    linked: ids,
    size: states.size,
    poll() {
      if (churn > 0) {
        clock += 3000;
        for (let i = 0; i < churn; i++) {
          const s = pickMover();
          if (!s) break;
          const next = Math.round((Number(s.state) + (rand() - 0.5) * 2) * 10) / 10;
          s.state = Number.isFinite(next) ? String(next) : '1';
          s.last_changed = iso(clock);
          s.last_updated = iso(clock);
        }
        version++;
        body = JSON.stringify([...states.values()]);
      }
      return { body, etag: `"bench-${version}"` };
    },
  };
}
