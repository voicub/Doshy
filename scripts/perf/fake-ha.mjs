#!/usr/bin/env node
// A fake Home Assistant for load tests: the REST and WebSocket surface the Doshy server uses, deterministic data, latency and fault injection, request statistics.
//   node scripts/perf/fake-ha.mjs [--port 3290] [--entities 1200] [--latency <ms>] [--jitter-ms 0] [--fail-rate 0..1] [--ws-stall <ms>] [--churn <changes per second>] [--token fake-token] [--down] [--seed 1] [--health]
// Fault injection (scripts/perf/fake-ha-faults.mjs): --ws-stall holds every WebSocket command except ping before it answers (a huge value never answers); subscribe_events and subscribe_entities push the changes made by drift mode, /__state and service calls; POST /__restart {downMs} kills every socket and refuses connections for downMs.
// `--unifi-lab` adds a SYNTHETIC UniFi home lab as the integrations register it (scripts/perf/fake-ha-unifi-lab.mjs): the import wizard's real-home case.
// `--owner-lab` adds a SYNTHETIC Proxmox and TrueNAS homelab (scripts/perf/fake-ha-owner-lab.mjs): two nodes, their guests with parents, TrueNAS apps; for the Rack Manager services.
// `--homelab` adds a SYNTHETIC homelab in an area Homelab (scripts/perf/fake-ha-homelab.mjs): gateway, PoE switch, NAS, servers, UPS, PDU, a rack door contact; for the Rack Manager.
// `--health` adds SYNTHETIC health data (scripts/perf/fake-ha-health.mjs): people, phones, Apple Health sensors and their history, for the Health panel and card.
// Then start Doshy with HA_URL=http://127.0.0.1:3290 HA_TOKEN=fake-token. Controls (not authenticated): GET /__stats, POST /__reset, GET/POST /__mode, POST /__state {entity_id, state, attributes?} (set or create one entity: a window contact, a cover position, a fan).
import http from 'node:http';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { setTimeout as sleep } from 'node:timers/promises';
import { acceptWebSocket } from './fake-ha-ws.mjs';
import { createRestarter, createWsHub, stall } from './fake-ha-faults.mjs';
import {
  buildHome,
  calendarEvents,
  createPrng,
  forecastRows,
  historyRows,
  logbookItems,
  statisticsMetadata,
  statisticsRows,
  u01,
} from './fake-ha-fixtures.mjs';

const MIN = 60_000;
const DAY = 86_400_000;
const MAX_BODY = 1024 * 1024;
const VERSION = '2025.1.0';
const JPEG = Buffer.from(
  '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=',
  'base64',
);
const PERIODS = { '5minute': 5 * MIN, hour: 60 * MIN, day: DAY, week: 7 * DAY, month: 30 * DAY };
const MODE_KEYS = {
  down: 'boolean',
  latencyMs: 'number',
  jitterMs: 'number',
  errorRate: 'number',
  hang: 'boolean',
  drift: 'boolean',
  churnPerSecond: 'number',
  wsStallMs: 'number',
};
const NORMALISE = [
  [/^\/api\/states\/.+/, '/api/states/:id'],
  [/^\/api\/history\/period\/.+/, '/api/history/period/:ts'],
  [/^\/api\/logbook\/.+/, '/api/logbook/:ts'],
  [/^\/api\/calendars\/.+/, '/api/calendars/:entity'],
  [/^\/api\/(camera_proxy|media_player_proxy|image_proxy)\/.+/, '/api/$1/:entity'],
  [/^\/api\/config\/automation\/config\/.+/, '/api/config/automation/config/:id'],
];
const SERVICES = {
  homeassistant: ['turn_on', 'turn_off', 'toggle'],
  light: ['turn_on', 'turn_off', 'toggle'],
  switch: ['turn_on', 'turn_off', 'toggle'],
  fan: ['turn_on', 'turn_off', 'toggle'],
  cover: ['open_cover', 'close_cover', 'set_cover_position', 'toggle'],
  lock: ['lock', 'unlock'],
  climate: ['set_temperature', 'set_hvac_mode', 'turn_on', 'turn_off'],
  media_player: ['media_play', 'media_pause', 'media_stop', 'turn_on', 'turn_off'],
  vacuum: ['start', 'return_to_base'],
  scene: ['turn_on'],
  script: ['turn_on'],
  automation: ['turn_on', 'turn_off', 'toggle', 'trigger', 'reload'],
  number: ['set_value'],
  select: ['select_option'],
  weather: ['get_forecasts'],
  notify: ['notify', 'mobile_app_phone', 'persistent_notification'],
  conversation: ['process'],
};
const FLIP = {
  on: 'off',
  off: 'on',
  open: 'closed',
  closed: 'open',
  locked: 'unlocked',
  unlocked: 'locked',
  playing: 'paused',
  paused: 'playing',
  idle: 'playing',
  docked: 'cleaning',
  cleaning: 'docked',
};
const SET = {
  turn_on: 'on',
  turn_off: 'off',
  open_cover: 'open',
  close_cover: 'closed',
  lock: 'locked',
  unlock: 'unlocked',
  media_play: 'playing',
  media_pause: 'paused',
  media_stop: 'idle',
  start: 'cleaning',
  return_to_base: 'docked',
};
const TURN_ON = { media_player: 'idle', climate: 'heat' };
const TURN_OFF = { media_player: 'off', climate: 'off' };

const httpError = (code, message) => Object.assign(new Error(message), { code });
const targetsOf = (data) =>
  [].concat(data.entity_id ?? data.target?.entity_id ?? []).filter((e) => typeof e === 'string');

/** Starts a fake Home Assistant; `port: 0` picks a free one. */
export async function startFakeHa(options = {}) {
  const {
    host = '127.0.0.1',
    port: wantPort = 0,
    entities = 1200,
    token = 'fake-token',
    seed = 1,
  } = options;
  const mode = {
    down: !!options.down,
    latencyMs: options.latencyMs ?? 0,
    jitterMs: options.jitterMs ?? 0,
    errorRate: options.errorRate ?? 0,
    hang: !!options.hang,
    drift: !!options.drift,
    churnPerSecond: options.churnPerSecond ?? 0,
    wsStallMs: options.wsStallMs ?? 0,
  };
  const home = buildHome({ entities, seed });
  options.extend?.(home);
  const jitter = createPrng(seed ^ 0x9e3779b9);
  const sensors = home.specs.filter((s) => s.kind && s.kind !== 'energy');
  const configs = new Map();
  const deleted = new Set();
  const persons = home.specs
    .filter((s) => s.domain === 'person')
    .map((s) => ({
      id: s.id.slice(7),
      name: s.name,
      user_id: null,
      device_trackers: [`device_tracker.${s.id.slice(7)}_phone`],
      picture: null,
    }));
  const zones = [
    {
      id: 'home',
      name: 'Home',
      latitude: home.config.latitude,
      longitude: home.config.longitude,
      radius: 100,
      passive: false,
      icon: 'mdi:home',
    },
  ];
  let version = 0;
  let statesCache = null;
  let driftCalls = 0;
  let stats;
  const hub = createWsHub();
  let restarter;
  let open = 0;
  const sockets = new Set();

  const resetStats = () => {
    stats = {
      startedAt: new Date().toISOString(),
      totals: { rest: 0, ws: 0, authFailures: 0, bytesOut: 0, refused: 0 },
      wsConnections: 0,
      perPath: new Map(),
      wsCommands: {},
      serviceCalls: {},
      maxConcurrent: open,
    };
    hub.reset();
  };
  resetStats();
  const record = (key, ms, bytes) => {
    const e = stats.perPath.get(key) ?? { count: 0, bytesOut: 0, ms: [] };
    e.ms[e.count % 5000] = ms;
    e.count++;
    e.bytesOut += bytes;
    stats.totals.bytesOut += bytes;
    stats.perPath.set(key, e);
  };
  const pct = (e, p) => {
    const a = [...e.ms].sort((x, y) => x - y);
    return Math.round(a[Math.min(a.length - 1, Math.ceil(p * (a.length - 1)))] * 10) / 10;
  };
  const snapshot = () => ({
    startedAt: stats.startedAt,
    totals: { ...stats.totals },
    wsConnections: stats.wsConnections,
    perPath: Object.fromEntries(
      [...stats.perPath].map(([k, e]) => [
        k,
        { count: e.count, bytesOut: e.bytesOut, p50Ms: pct(e, 0.5), p95Ms: pct(e, 0.95) },
      ]),
    ),
    wsCommands: { ...stats.wsCommands },
    serviceCalls: { ...stats.serviceCalls },
    openSockets: open,
    maxConcurrent: stats.maxConcurrent,
    ws: hub.snapshot(),
    restarts: restarter.restarts,
  });
  const delay = () =>
    mode.latencyMs || mode.jitterMs ? sleep(mode.latencyMs + jitter() * mode.jitterMs) : undefined;

  const touch = (st, state) => {
    const before = hub.watching ? structuredClone(st) : null;
    const now = new Date().toISOString();
    if (state !== undefined && state !== st.state) {
      st.state = state;
      st.last_changed = now;
    }
    st.last_updated = now;
    if (before) hub.publish(before, st);
    version++;
  };
  const driftStates = () => {
    driftCalls++;
    for (const s of sensors) {
      const u = u01(`d${driftCalls}${s.id}`);
      if (u < 0.05)
        touch(
          home.states.get(s.id),
          String(+(Number(home.states.get(s.id).state) * (0.99 + u * 0.2)).toFixed(2)),
        );
    }
  };
  const statesBody = () => {
    if (mode.drift) driftStates();
    if (!statesCache || statesCache.version !== version)
      statesCache = { version, body: JSON.stringify([...home.states.values()]) };
    return statesCache.body;
  };
  // A live home: `churnPerSecond` random sensors change every second (a real Home Assistant is never quiet), whatever the clients do.
  let churnTimer;
  const startChurn = () => {
    clearInterval(churnTimer);
    if (!(mode.churnPerSecond > 0)) return;
    churnTimer = setInterval(() => {
      for (let i = 0; i < mode.churnPerSecond; i++) {
        const st = home.states.get(sensors[Math.floor(jitter() * sensors.length)].id);
        touch(st, String(+(Number(st.state) * (0.99 + jitter() * 0.02)).toFixed(2)));
      }
    }, 1000);
    churnTimer.unref();
  };
  startChurn();

  function applyService(domain, service, data) {
    const key = `${domain}.${service}`;
    stats.serviceCalls[key] = (stats.serviceCalls[key] ?? 0) + 1;
    const changed = [];
    for (const id of targetsOf(data)) {
      const st = home.states.get(id);
      if (!st) continue;
      const dom = id.split('.')[0];
      const a = st.attributes;
      let next = SET[service];
      if (service === 'turn_on') next = TURN_ON[dom] ?? 'on';
      else if (service === 'turn_off') next = TURN_OFF[dom] ?? 'off';
      else if (service === 'toggle') next = FLIP[st.state];
      else if (service === 'set_hvac_mode') next = data.hvac_mode;
      else if (service === 'set_value') next = String(data.value);
      else if (service === 'select_option') next = data.option;
      else if (service === 'set_cover_position')
        [a.current_position, next] = [data.position, data.position > 0 ? 'open' : 'closed'];
      else if (service === 'set_temperature') a.temperature = data.temperature;
      else if (service === 'trigger') a.last_triggered = new Date().toISOString();
      if (dom === 'light' && service === 'turn_on') {
        if (data.brightness_pct !== undefined)
          a.brightness = Math.round((data.brightness_pct * 255) / 100);
        if (data.brightness !== undefined) a.brightness = data.brightness;
        if (data.rgb_color) a.rgb_color = data.rgb_color;
      }
      if (dom === 'light' && next === 'off') a.brightness = null;
      touch(st, typeof next === 'string' ? next : undefined);
      changed.push(st);
    }
    return changed;
  }

  const forecastOf = (data) => ({
    [data.entity_id ?? targetsOf(data)[0]]: {
      forecast: forecastRows(data.type ?? 'hourly', Date.now()),
    },
  });
  const callService = (domain, service, data, returnResponse) => {
    const changed = applyService(domain, service, data);
    const ctx = {
      id: `01FAKECTX${(version % 1e6).toString().padStart(17, '0')}`,
      parent_id: null,
      user_id: null,
    };
    if (domain === 'weather' && service === 'get_forecasts')
      return { changed_states: [], service_response: forecastOf(data), context: ctx };
    return returnResponse
      ? { changed_states: changed, service_response: {}, context: ctx }
      : changed;
  };

  const flags = (url) => ({
    minimal: url.searchParams.has('minimal_response'),
    noAttributes: url.searchParams.has('no_attributes'),
  });
  const rangeOf = (startText, endText) => {
    const start = Date.parse(startText);
    const end = endText ? Date.parse(endText) : start + DAY;
    if (!Number.isFinite(start) || !Number.isFinite(end)) throw httpError(400, 'Invalid datetime');
    return [start, end];
  };
  const specOf = (id, domain) =>
    home.specs.find((s) => s.id === id && (!domain || s.domain === domain));
  const mediaBytes = (req, entity, domain) => {
    const spec = specOf(entity, domain);
    if (!spec) return { status: 404, json: { message: 'Not found' } };
    const bucket = Math.floor(Date.now() / 5000);
    const etag = `"${spec.n}-${bucket}"`;
    const headers = {
      etag,
      'last-modified': new Date(bucket * 5000).toUTCString(),
      'cache-control': 'no-cache',
    };
    return req.headers['if-none-match'] === etag
      ? { status: 304, headers }
      : { status: 200, bytes: JPEG, type: 'image/jpeg', headers };
  };
  const automationConfig = (id) => {
    if (deleted.has(id)) return null;
    const st = [...home.states.values()].find(
      (s) => s.entity_id.startsWith('automation.') && s.attributes.id === id,
    );
    if (configs.has(id)) return configs.get(id);
    const light = home.specs.find((s) => s.domain === 'light');
    return st
      ? {
          id,
          alias: st.attributes.friendly_name,
          description: '',
          mode: 'single',
          trigger: [{ platform: 'state', entity_id: sensors[0]?.id ?? 'sensor.none', to: 'on' }],
          condition: [],
          action: [{ service: 'light.turn_on', target: { entity_id: light?.id ?? 'light.none' } }],
        }
      : null;
  };

  /** One REST request after auth: `{ status, json | text | bytes, type, headers }`. */
  function rest(req, url, body) {
    const seg = decodeURIComponent(url.pathname).split('/').slice(2);
    const [head, a, b] = seg;
    const m = req.method;
    const ok = (json) => ({ status: 200, json });
    const missing = { status: 404, json: { message: 'Entity not found.' } };
    if (!head && m === 'GET') return ok({ message: 'API running.' });
    if (head === 'config' && !a && m === 'GET') return ok(home.config);
    if (head === 'states' && !a && m === 'GET')
      return { status: 200, text: statesBody(), type: 'application/json' };
    if (head === 'states' && a && m === 'GET')
      return home.states.has(a) ? ok(home.states.get(a)) : missing;
    if (head === 'services' && !a && m === 'GET')
      return ok(
        Object.entries(SERVICES).map(([domain, names]) => ({
          domain,
          services: Object.fromEntries(
            names.map((n) => [n, { name: n, description: '', fields: {} }]),
          ),
        })),
      );
    if (head === 'services' && a && b && m === 'POST')
      return ok(callService(a, b, body, url.searchParams.has('return_response')));
    if (head === 'template' && m === 'POST') return templateReply(body.template ?? '');
    if (head === 'history' && a === 'period' && m === 'GET') {
      const [start, end] = rangeOf(seg[2], url.searchParams.get('end_time'));
      const ids = (
        url.searchParams.get('filter_entity_id') ??
        home.specs
          .slice(0, 20)
          .map((s) => s.id)
          .join(',')
      ).split(',');
      const out = ids.flatMap((id) =>
        home.states.has(id)
          ? [historyRows(specOf(id), home.states.get(id), start, end, flags(url))]
          : [],
      );
      return ok(out);
    }
    if (head === 'logbook' && m === 'GET') {
      const [start, end] = rangeOf(a, url.searchParams.get('end_time'));
      const ids = (url.searchParams.get('entity') ?? '').split(',').filter(Boolean);
      return ok(logbookItems(home, ids, start, end, (t) => new Date(t).toISOString()));
    }
    if (head === 'calendars' && !a && m === 'GET')
      return ok([
        { entity_id: 'calendar.family', name: 'Family' },
        { entity_id: 'calendar.work', name: 'Work' },
      ]);
    if (head === 'calendars' && a && m === 'GET')
      return ok(calendarEvents(a, Date.parse(url.searchParams.get('start') ?? '') || Date.now()));
    if (
      (head === 'camera_proxy' || head === 'media_player_proxy' || head === 'image_proxy') &&
      a &&
      m === 'GET'
    )
      return mediaBytes(req, a, head === 'camera_proxy' ? 'camera' : 'media_player');
    if (head === 'conversation' && a === 'process' && m === 'POST')
      return ok({
        response: {
          response_type: 'action_done',
          language: body.language ?? 'en',
          data: { targets: [], success: [], failed: [] },
          speech: { plain: { speech: 'Done', extra_data: null } },
        },
        conversation_id: '01FAKECONVERSATION0000000000',
        continue_conversation: false,
      });
    if (head === 'config' && a === 'automation' && seg[2] === 'config' && seg[3])
      return automationReply(m, seg[3], body);
    return { status: 404, json: { message: 'Not found' } };
  }

  function templateReply(template) {
    const rows = [...home.areaEntities].map(([id, list]) => ({
      id,
      name: home.areas.find((x) => x.area_id === id).name,
      floor: home.areas.find((x) => x.area_id === id).floor_id,
      entities: list,
    }));
    const withFloors = template.includes('floors()');
    const areas = withFloors ? rows : rows.map(({ floor, ...r }) => r);
    const out = template.includes("'floors'")
      ? {
          floors: withFloors ? home.floors.map((f) => ({ id: f.floor_id, name: f.name })) : [],
          areas,
        }
      : areas;
    return { status: 200, text: JSON.stringify(out), type: 'text/plain; charset=utf-8' };
  }

  function automationReply(method, id, body) {
    const cfg = automationConfig(id);
    if (method === 'GET')
      return cfg
        ? { status: 200, json: cfg }
        : { status: 404, json: { message: 'Resource not found' } };
    if (method === 'POST') {
      deleted.delete(id);
      configs.set(id, { ...body, id });
      return { status: 200, json: { result: 'ok' } };
    }
    if (method === 'DELETE' && cfg) {
      configs.delete(id);
      deleted.add(id);
      return { status: 200, json: { result: 'ok' } };
    }
    return { status: 404, json: { message: 'Resource not found' } };
  }

  const energy = () => home.statIds.map((id) => specOf(id)).filter((s) => s.kind === 'energy');
  /** One WebSocket command: its `result`, or a thrown error with a `code`. */
  function wsResult(msg) {
    const range = () => [Date.parse(msg.start_time), Date.parse(msg.end_time)];
    switch (msg.type) {
      case 'config/area_registry/list':
        return home.areas;
      case 'config/floor_registry/list':
        return home.floors;
      case 'config/device_registry/list':
        return home.devices;
      case 'config/entity_registry/list':
        return home.registry;
      case 'get_states':
        return [...home.states.values()];
      case 'get_config':
        return home.config;
      case 'get_services':
        return Object.fromEntries(
          Object.entries(SERVICES).map(([d, n]) => [
            d,
            Object.fromEntries(n.map((s) => [s, { name: s, fields: {} }])),
          ]),
        );
      case 'auth/current_user':
        return {
          id: 'fake-user',
          name: 'Fake',
          is_owner: true,
          is_admin: true,
          credentials: [],
          mfa_modules: [],
        };
      case 'subscribe_events':
      case 'subscribe_entities':
      case 'persistent_notification/subscribe':
      case 'weather/subscribe_forecast':
        return null;
      case 'recorder/statistics_during_period': {
        const [start, end] = range();
        return statisticsRows(
          home,
          msg.statistic_ids ?? home.statIds,
          start,
          end,
          PERIODS[msg.period] ?? PERIODS['5minute'],
        );
      }
      case 'recorder/get_statistics_metadata':
        return statisticsMetadata(home, msg.statistic_ids ?? home.statIds);
      case 'recorder/list_statistic_ids':
        return statisticsMetadata(home, home.statIds);
      case 'logbook/get_events': {
        const [start, end] = range();
        return logbookItems(home, msg.entity_ids ?? [], start, end, (t) => t / 1000);
      }
      case 'persistent_notification/get':
        return [1, 2, 3].map((i) => ({
          notification_id: `fake_${i}`,
          title: `Notice ${i}`,
          message: `Fake notification ${i}`,
          created_at: new Date(Date.UTC(2026, 0, i)).toISOString(),
          status: 'unread',
        }));
      case 'energy/get_prefs': {
        const [grid, back, solar, ...rest] = energy();
        return {
          energy_sources: [
            {
              type: 'grid',
              flow_from: [
                {
                  stat_energy_from: grid?.id,
                  stat_cost: null,
                  entity_energy_price: null,
                  number_energy_price: 0.2,
                },
              ],
              flow_to: [
                {
                  stat_energy_to: back?.id,
                  stat_compensation: null,
                  entity_energy_price: null,
                  number_energy_price: 0.05,
                },
              ],
              cost_adjustment_day: 0,
            },
            { type: 'solar', stat_energy_from: solar?.id, config_entry_solar_forecast: null },
          ],
          device_consumption: rest.map((s) => ({ stat_consumption: s.id })),
        };
      }
      case 'person/list':
        return { storage: persons, config: [] };
      case 'person/create':
        return crud(persons, 'p', msg, 'person_id');
      case 'person/update':
        return crud(persons, 'p', msg, 'person_id');
      case 'person/delete':
        return crud(persons, 'p', msg, 'person_id');
      case 'zone/list':
        return zones;
      case 'zone/create':
        return crud(zones, 'z', msg, 'zone_id');
      case 'zone/update':
        return crud(zones, 'z', msg, 'zone_id');
      case 'zone/delete':
        return crud(zones, 'z', msg, 'zone_id');
      case 'calendar/event/delete':
      case 'calendar/event/create':
      case 'calendar/event/update':
        return null;
      case 'conversation/agent/list':
        return {
          agents: [
            { id: 'conversation.home_assistant', name: 'Home Assistant', supported_languages: '*' },
          ],
        };
      case 'assist_pipeline/pipeline/list':
        return {
          pipelines: [
            {
              id: 'fake',
              name: 'Home Assistant',
              language: 'en',
              conversation_engine: 'conversation.home_assistant',
            },
          ],
          preferred_pipeline: 'fake',
        };
      case 'call_service': {
        const data = { ...msg.service_data, ...(msg.target ? { target: msg.target } : {}) };
        const r = callService(msg.domain, msg.service, data, !!msg.return_response);
        return msg.return_response
          ? { context: r.context, response: r.service_response }
          : { context: { id: 'fakectx', parent_id: null, user_id: null } };
      }
      default:
        throw httpError('unknown_command', `Unknown command: ${msg.type}`);
    }
  }
  /** person/zone create, update and delete over an in-memory list; the verb is the end of the command type. */
  function crud(list, prefix, msg, idKey) {
    const verb = msg.type.split('/')[1];
    const { id: _id, type: _type, ...fields } = msg;
    if (verb === 'create') {
      const item = { id: `${prefix}${list.length + 1}`, ...fields };
      list.push(item);
      return item;
    }
    const at = list.findIndex((x) => x.id === msg[idKey]);
    if (at < 0) throw httpError('not_found', 'Unable to find item');
    if (verb === 'delete') {
      list.splice(at, 1);
      return null;
    }
    const { [idKey]: _drop, ...patch } = fields;
    return (list[at] = { ...list[at], ...patch });
  }

  const readBody = (req) =>
    new Promise((resolve) => {
      const chunks = [];
      let size = 0;
      req.on('data', (c) => {
        size += c.length;
        if (size <= MAX_BODY) chunks.push(c);
      });
      req.on('end', () => {
        try {
          resolve(
            size > MAX_BODY
              ? null
              : chunks.length
                ? JSON.parse(Buffer.concat(chunks).toString('utf8'))
                : {},
          );
        } catch {
          resolve(null);
        }
      });
    });
  const send = (res, key, t0, r) => {
    const payload =
      r.bytes ??
      (r.text !== undefined
        ? Buffer.from(r.text)
        : r.json !== undefined
          ? Buffer.from(JSON.stringify(r.json))
          : Buffer.alloc(0));
    const type = r.type ?? (r.json !== undefined ? 'application/json' : undefined);
    res.writeHead(r.status, {
      ...(type ? { 'content-type': type } : {}),
      'content-length': payload.length,
      ...r.headers,
    });
    res.end(r.status === 304 ? undefined : payload);
    record(key, performance.now() - t0, r.status === 304 ? 0 : payload.length);
  };

  async function control(req, res, url) {
    const reply = (status, json) => {
      const body = JSON.stringify(json);
      res.writeHead(status, {
        'content-type': 'application/json',
        'content-length': Buffer.byteLength(body),
      });
      res.end(body);
    };
    if (req.method === 'GET' && url.pathname === '/__stats') return reply(200, snapshot());
    if (req.method === 'GET' && url.pathname === '/__mode') return reply(200, mode);
    if (req.method === 'POST' && url.pathname === '/__reset')
      return (resetStats(), reply(200, { ok: true }));
    // POST /__state { entity_id, state, attributes? }: set (or create) one entity, as a device would report it: a window contact, a cover position, a fan.
    if (req.method === 'POST' && url.pathname === '/__state') {
      const body = await readBody(req);
      const id = body && typeof body === 'object' ? body.entity_id : undefined;
      if (
        typeof id !== 'string' ||
        !/^[a-z0-9_]+\.[a-z0-9_]+$/.test(id) ||
        body.state === undefined
      )
        return reply(400, { error: 'entity_id and state expected' });
      const now = new Date().toISOString();
      const st = home.states.get(id) ?? {
        entity_id: id,
        state: 'unknown',
        attributes: {},
        last_changed: now,
        last_updated: now,
        context: { id: 'fake', parent_id: null, user_id: null },
      };
      if (body.attributes && typeof body.attributes === 'object')
        Object.assign(st.attributes, body.attributes);
      home.states.set(id, st);
      touch(st, String(body.state));
      return reply(200, st);
    }
    if (req.method === 'POST' && url.pathname === '/__mode') {
      const body = await readBody(req);
      if (!body || typeof body !== 'object') return reply(400, { error: 'JSON object expected' });
      try {
        api.setMode(body);
      } catch (e) {
        return reply(400, { error: e.message });
      }
      return reply(200, mode);
    }
    // POST /__restart { downMs }: every socket is destroyed and connections are refused for downMs, then Home Assistant "comes back" (stats are kept).
    if (req.method === 'POST' && url.pathname === '/__restart') {
      const body = await readBody(req);
      const downMs = body && typeof body === 'object' ? Number(body.downMs ?? 0) : NaN;
      if (!Number.isFinite(downMs) || downMs < 0) return reply(400, { error: 'downMs expected' });
      return restarter.restart(api.port, downMs)
        ? reply(200, { ok: true, downMs })
        : reply(409, { error: 'a restart is already running' });
    }
    reply(404, { error: 'unknown control path' });
  }

  async function handle(req, res) {
    const t0 = performance.now();
    const url = new URL(req.url, 'http://fake-ha');
    if (url.pathname.startsWith('/__')) return control(req, res, url);
    if (mode.down) return (stats.totals.refused++, req.socket.destroy());
    const key = `${req.method} ${NORMALISE.reduce((p, [re, to]) => p.replace(re, to), url.pathname)}`;
    stats.totals.rest++;
    const body = req.method === 'GET' || req.method === 'HEAD' ? {} : await readBody(req);
    if (req.headers.authorization !== `Bearer ${token}`) {
      stats.totals.authFailures++;
      return send(res, key, t0, { status: 401, json: { message: 'Unauthorized' } });
    }
    if (mode.hang) return;
    await delay();
    if (mode.errorRate > 0 && jitter() < mode.errorRate)
      return send(res, key, t0, { status: 500, json: { message: 'Injected failure' } });
    if (!url.pathname.startsWith('/api'))
      return send(res, key, t0, { status: 404, json: { message: 'Not found' } });
    if (body === null) return send(res, key, t0, { status: 400, json: { message: 'Bad JSON' } });
    try {
      send(res, key, t0, rest(req, url, body));
    } catch (e) {
      send(res, key, t0, {
        status: typeof e.code === 'number' ? e.code : 500,
        json: { message: e.message },
      });
    }
  }

  function onUpgrade(req, socket) {
    const url = new URL(req.url, 'http://fake-ha');
    if (url.pathname !== '/api/websocket' || !req.headers['sec-websocket-key'])
      return void socket.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
    if (mode.down) {
      stats.totals.refused++;
      return void socket.end('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n');
    }
    stats.wsConnections++;
    let authed = false;
    const ws = acceptWebSocket(
      req,
      socket,
      async (text) => {
        let msg;
        try {
          msg = JSON.parse(text);
        } catch {
          return ws.close(1007);
        }
        if (!authed) {
          if (msg.type !== 'auth') return;
          if (msg.access_token === token)
            return void (
              (authed = true),
              hub.authenticated(conn),
              ws.send(JSON.stringify({ type: 'auth_ok', ha_version: VERSION }))
            );
          stats.totals.authFailures++;
          ws.send(
            JSON.stringify({ type: 'auth_invalid', message: 'Invalid access token or password' }),
          );
          return ws.close(1000);
        }
        if (msg.type === 'ping') return ws.send(JSON.stringify({ id: msg.id, type: 'pong' }));
        const t0 = performance.now();
        stats.totals.ws++;
        stats.wsCommands[msg.type] = (stats.wsCommands[msg.type] ?? 0) + 1;
        if (mode.hang) return;
        await stall(mode.wsStallMs);
        await delay();
        let reply;
        let after;
        try {
          if (mode.errorRate > 0 && jitter() < mode.errorRate)
            throw httpError('unknown_error', 'Injected failure');
          const sub = hub.command(conn, msg, () => [...home.states.values()]);
          after = sub?.after;
          reply = {
            id: msg.id,
            type: 'result',
            success: true,
            result: sub ? sub.result : wsResult(msg),
          };
        } catch (e) {
          reply = {
            id: msg.id,
            type: 'result',
            success: false,
            error: { code: e.code ?? 'unknown_error', message: e.message },
          };
        }
        const out = JSON.stringify(reply);
        ws.send(out);
        after?.();
        record(`WS ${msg.type}`, performance.now() - t0, Buffer.byteLength(out));
      },
      () => hub.closed(conn),
    );
    const conn = hub.opened(ws);
    if (!mode.hang) ws.send(JSON.stringify({ type: 'auth_required', ha_version: VERSION }));
  }

  const server = http.createServer((req, res) => {
    handle(req, res).catch(() => res.destroy());
  });
  server.keepAliveTimeout = 5000;
  server.on('upgrade', onUpgrade);
  restarter = createRestarter(server, sockets, host);
  server.on('connection', (socket) => {
    sockets.add(socket);
    open++;
    stats.maxConcurrent = Math.max(stats.maxConcurrent, open);
    socket.on('close', () => {
      sockets.delete(socket);
      open--;
    });
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(wantPort, host, resolve);
  });
  const port = server.address().port;

  const api = {
    port,
    url: `http://${host}:${port}`,
    stats: snapshot,
    reset: resetStats,
    setMode(partial) {
      const next = { ...mode };
      for (const [k, v] of Object.entries(partial)) {
        if (!(k in MODE_KEYS) || typeof v !== MODE_KEYS[k])
          throw new Error(`bad mode key or type: ${k}`);
        next[k] = k === 'errorRate' ? Math.min(1, Math.max(0, v)) : v;
      }
      Object.assign(mode, next);
      startChurn();
    },
    async close() {
      clearInterval(churnTimer);
      restarter.stop();
      for (const s of sockets) s.destroy();
      await new Promise((resolve) => server.close(resolve));
    },
  };
  return api;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values: v } = parseArgs({
    options: {
      port: { type: 'string', default: '3290' },
      entities: { type: 'string', default: '1200' },
      'latency-ms': { type: 'string', default: '0' },
      'jitter-ms': { type: 'string', default: '0' },
      token: { type: 'string', default: 'fake-token' },
      down: { type: 'boolean', default: false },
      seed: { type: 'string', default: '1' },
      health: { type: 'boolean', default: false },
      homelab: { type: 'boolean', default: false },
      'unifi-lab': { type: 'boolean', default: false },
      'owner-lab': { type: 'boolean', default: false },
      latency: { type: 'string' },
      'fail-rate': { type: 'string', default: '0' },
      'ws-stall': { type: 'string', default: '0' },
      churn: { type: 'string', default: '0' },
    },
  });
  const adders = [
    v.health && (await import('./fake-ha-health.mjs')).addHealth,
    v.homelab && (await import('./fake-ha-homelab.mjs')).addHomelab,
    v['unifi-lab'] && (await import('./fake-ha-unifi-lab.mjs')).addUnifiLab,
    v['owner-lab'] && (await import('./fake-ha-owner-lab.mjs')).addOwnerLab,
  ].filter(Boolean);
  const extend = adders.length ? (home) => adders.forEach((add) => add(home)) : undefined;
  const fake = await startFakeHa({
    port: Number(v.port),
    entities: Number(v.entities),
    latencyMs: Number(v.latency ?? v['latency-ms']),
    jitterMs: Number(v['jitter-ms']),
    errorRate: Number(v['fail-rate']),
    wsStallMs: Number(v['ws-stall']),
    churnPerSecond: Number(v.churn),
    token: v.token,
    down: v.down,
    seed: Number(v.seed),
    extend,
  });
  console.log(`fake-ha listening on ${fake.url}`);
  for (const sig of ['SIGINT', 'SIGTERM'])
    process.on(sig, () => fake.close().then(() => process.exit(0)));
}
