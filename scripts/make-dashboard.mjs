#!/usr/bin/env node
// Writes a native Home Assistant dashboard (sections views, Doshy cards plus built-in cards) for the home it reads, organised by room: Home (the whole house), one view per room, a Homelab
// view (servers and their services, found from the device registry) where the homelab area stands, then Energy, People, Maintenance and Kiosk. As YAML to paste into the raw configuration editor and/or as JSON for `lovelace/config/save`. The home is read from a Doshy server (read-only
// GETs of /api/ha/*, only a source of entity ids: the dashboard itself never depends on the Doshy app), a states file you export from Home Assistant (`hass-cli --output json state list`,
// or GET /api/states), or a list of ids. Nothing is invented.
//   node scripts/make-dashboard.mjs --url http://localhost:3001 --out docs/lovelace-dashboard/home.yaml
//   node scripts/make-dashboard.mjs --file states.json [--areas-file areas.json] [--registry-file registry.json]
//   node scripts/make-dashboard.mjs --ids docs/lovelace-dashboard/entities.json         (ids only: the rest is guessed from the names)
// Options: --home <id> (a Doshy home, header X-Doshy-Home), --config <file> (roles, names, hidden ids, rooms, plan rooms: docs/lovelace-dashboard/dashboard.config.json),
//          --look <preset> (write this Look on every Doshy card; unset: the integration's default look applies), --no-3d (leave out the 3D cards), --title <text>, --out <file> (YAML),
//          --json <file> (the same dashboard as JSON, for lovelace/config/save).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { buildDashboard } from './dashboard/build.mjs';
import { buildHome, entriesFromIds, entriesFromStates } from './dashboard/model.mjs';
import { emit } from './dashboard/yaml-emit.mjs';

const DEFAULT_CONFIG = 'docs/lovelace-dashboard/dashboard.config.json';
const FLAGS = new Set(['--no-3d']);

export function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) throw new Error(`unexpected argument: ${a}`);
    const key = a.slice(2);
    if (FLAGS.has(a)) out[key] = true;
    else if (argv[i + 1] === undefined || argv[i + 1].startsWith('--'))
      throw new Error(`${a} needs a value`);
    else out[key] = argv[++i];
  }
  return out;
}

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

const TRIES = 4;
const RETRY_MS = 2500;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** One GET of the Doshy server, tried again when it answers badly (the server is flaky under load: a timeout, a wrong shape). `accept` says whether the answer is the one wanted. */
async function fetchJson(base, path, home, required, accept = () => true) {
  let last = 'no answer';
  for (let i = 0; i < TRIES; i++) {
    try {
      const res = await fetch(`${base}/api/ha/${path}`, {
        headers: home ? { 'x-doshy-home': home } : {},
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = await res.json();
      if (accept(body)) return body;
      last = 'an answer of the wrong shape';
    } catch (e) {
      last = e.message;
    }
    if (i < TRIES - 1) await wait(RETRY_MS);
  }
  if (required)
    throw new Error(
      `could not read ${base}/api/ha/${path}: ${last}. Is the Doshy server running and Home Assistant reachable?`,
    );
  return null;
}

/** The full registry (devices included) comes from a token that may read the registries; an area-only answer (`source: template`) has no devices. */
const fullRegistry = (body) => body?.source === 'websocket' && Array.isArray(body.devices);

/** The input of the home: `{ entries, areas, entityArea, devices, energyDashboard }` from a server, saved files or an id list. */
export async function readHome(args) {
  if (args.ids)
    return {
      entries: entriesFromIds(readJson(args.ids)),
      areas: [],
      entityArea: {},
      devices: [],
      energyDashboard: false,
    };
  if (args.file) {
    const areas = args['areas-file'] ? readJson(args['areas-file']) : { areas: [], entityArea: {} };
    const registry = args['registry-file'] ? readJson(args['registry-file']) : {};
    return {
      entries: entriesFromStates(readJson(args.file), registry.entities ?? []),
      ...areas,
      devices: registry.devices ?? [],
      energyDashboard: false,
    };
  }
  const base = (args.url ?? 'http://localhost:3001').replace(/\/$/, '');
  const states = await fetchJson(base, 'states', args.home, true, Array.isArray);
  const [areas, registry, energy] = await Promise.all([
    fetchJson(base, 'areas', args.home, false),
    // the registry decides which entity is which device: an area-only answer is asked for again, and said out loud when it stays that way
    fetchJson(base, 'registry', args.home, false, fullRegistry).then(
      (body) => body ?? fetchJson(base, 'registry', args.home, false),
    ),
    fetchJson(base, 'energy-prefs', args.home, false),
  ]);
  if (!fullRegistry(registry))
    console.error(
      'make-dashboard: the registry came back without devices (an area-only answer): the Homelab view cannot be told which entity is which device.',
    );
  return {
    entries: entriesFromStates(states, registry?.entities ?? []),
    areas: areas?.areas ?? [],
    entityArea: areas?.entityArea ?? {},
    devices: registry?.devices ?? [],
    energyDashboard: Object.keys(energy?.guess ?? {}).length > 0,
  };
}

/** The dashboard as plain data: `{ title, views }` (comment keys of the YAML writer included). */
export function compose(input, config, args) {
  const home = buildHome(input.entries, {
    areas: input.areas,
    entityArea: input.entityArea,
    energyDashboard: input.energyDashboard,
    roles: config.roles,
    names: config.names,
    hide: config.hide,
    hidePlatforms: config.hidePlatforms,
    assign: config.assign,
    skipAreas: config.areas?.skip,
    areaOrder: config.areas?.order,
    mergeAreas: config.areas?.merge,
    areaNames: config.areas?.names,
    planRooms: config.planRooms,
    devices: input.devices,
    homelab: config.homelab,
    cameras: Boolean(config.cameras),
  });
  // a home that says it has a homelab (`homelab.require`) never gets a dashboard without its Homelab view, whatever the registry answered
  if (config.homelab?.require && !home.lab)
    throw new Error(
      'the config requires a Homelab view but the registry holds no homelab devices: is the registry complete (source websocket, devices included)?',
    );
  return buildDashboard(home, {
    title: args.title ?? config.title,
    look: args.look ?? config.look ?? null,
    cards3d: !args['no-3d'] && Boolean(config.cards3d),
    rackName: config.homelab?.rackView ?? '',
    dashboardPath: config.dashboardPath,
  });
}

/** The dashboard as JSON text: the same data, without the comment keys of the YAML. */
export const toJson = (dashboard) =>
  `${JSON.stringify(dashboard, (k, v) => (k.startsWith('# ') ? undefined : v), 2)}\n`;

export function render(input, config, args) {
  const dashboard = compose(input, config, args);
  const header = [
    'Doshy dashboard for Home Assistant: Settings > Dashboards > Add dashboard > open it > three dots > Raw configuration editor > paste all of this.',
    'Generated by scripts/make-dashboard.mjs from the entities of your home (docs/lovelace-dashboard.md). Edit freely, or regenerate after adding devices.',
    'Regenerate: node scripts/make-dashboard.mjs --url http://localhost:3001 --out docs/lovelace-dashboard/home.yaml --json docs/lovelace-dashboard/home.json',
    'The Doshy cards come with the Doshy integration (HACS); built-in cards need nothing. card_mod is not used.',
  ];
  return emit(dashboard, header);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    const args = parseArgs(process.argv.slice(2));
    const configFile = args.config ?? (existsSync(DEFAULT_CONFIG) ? DEFAULT_CONFIG : null);
    const input = await readHome(args);
    const config = configFile ? readJson(configFile) : {};
    if (args.json) writeFileSync(args.json, toJson(compose(input, config, args)));
    const yaml = render(input, config, args);
    if (args.out) writeFileSync(args.out, yaml);
    else if (!args.json) process.stdout.write(yaml);
  } catch (e) {
    console.error(`make-dashboard: ${e.message}`);
    process.exit(1);
  }
}
