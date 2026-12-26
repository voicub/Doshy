import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, test } from 'vitest';
import type { CardSpec } from '@/features/lovelace/domain/lovelace-spec.model';
import { validateConfig } from '@/features/lovelace/domain/lovelace-schema.utils';

// The dashboard (docs/lovelace-dashboard/home.yaml, and what the generator makes for any home) held to the real card specs: every Doshy card config passes the same validator the
// cards use, every entity id exists, every card type is known, grid options and visibility conditions are well formed, nothing needs a card that is not installed.

type Json = unknown;
type Rec = Record<string, unknown>;
const root = process.cwd();
// The generator and the YAML reader are plain `.mjs` scripts with no type declarations (allowJs is off), so a static import cannot be typed: they are loaded by file URL.
const load = async <T>(file: string): Promise<T> =>
  (await import(/* @vite-ignore */ pathToFileURL(join(root, file)).href)) as T;
const readJson = (file: string): Json => JSON.parse(readFileSync(join(root, file), 'utf8'));
const isRec = (v: unknown): v is Rec => !!v && typeof v === 'object' && !Array.isArray(v);

const modules = import.meta.glob('../../../src/features/lovelace/domain/doshy-*.spec.ts', {
  eager: true,
}) as Record<string, Record<string, unknown>>;
const isSpec = (v: unknown): v is CardSpec =>
  isRec(v) && 'type' in v && 'fields' in v && 'elements' in v;
const specs = new Map(
  Object.values(modules)
    .flatMap((m) => Object.values(m).filter(isSpec))
    .map((s) => [s.type, s]),
);

const BUILT_IN = new Set([
  'heading',
  'tile',
  'entities',
  'entity-filter',
  'thermostat',
  'alarm-panel',
  'map',
  'calendar',
  'todo-list',
  'logbook',
  'history-graph',
  'statistics-graph',
  'picture-entity',
  'picture-elements',
  'markdown',
  'button',
  'glance',
  'gauge',
  'sensor',
  'grid',
  'horizontal-stack',
  'vertical-stack',
  'weather-forecast',
  'media-control',
  'light',
  'energy-distribution',
  'energy-usage-graph',
  'energy-sources-table',
  'energy-date-selection',
  'energy-solar-graph',
  'energy-grid-neutrality-gauge',
  'energy-carbon-consumed-gauge',
  'energy-self-sufficiency-gauge',
  'energy-solar-consumed-gauge',
  'energy-devices-graph',
  'energy-devices-detail-graph',
  'area',
  'clock',
  'webpage',
  'iframe',
  'conditional',
]);
const IFRAME_CARD = 'custom:doshy-card'; // the 3D home card: plain JavaScript, no spec
const IFRAME_KEYS: Record<string, true> = {
  view: true,
  height: true,
  interactive: true,
  lazy: true,
  plan: true,
  theme: true,
  title: true,
  kiosk: true,
  url: true,
  dashboard: true,
  panel: true,
};

/** The iframe card must ask for the 3D house, one room or a rack, in a shape that follows its width, that takes taps and waits for a tap on a phone. */
function iframeProblems(card: Rec): string[] {
  const out: string[] = [];
  if (!/^(?:3d|room:\S.*|rack(?::\S.*)?)$/.test(String(card.view)))
    out.push('view must be 3d, room:<name>, rack or rack:<name>');
  if (card.panel !== undefined && !/^rack/.test(String(card.view)))
    out.push('panel is for a rack view');
  if (!/^\d+\/\d+$/.test(String(card.height))) out.push('height must be a ratio such as 4/3');
  if (card.interactive !== true) out.push('the 3D card is interactive');
  if (card.lazy !== 'phone' && card.lazy !== false)
    out.push('the 3D card waits for a tap on a phone (lazy: phone), or is a wall screen (false)');
  for (const k of Object.keys(card))
    if (k !== 'type' && !COMMON_KEYS.has(k) && !IFRAME_KEYS[k])
      out.push(`"${k}" is not an option of the 3D card`);
  return out;
}

function navigationPaths(node: unknown, out: string[] = []): string[] {
  if (Array.isArray(node)) node.forEach((n) => navigationPaths(n, out));
  else if (isRec(node)) {
    if (typeof node.navigation_path === 'string') out.push(node.navigation_path);
    Object.values(node).forEach((v) => navigationPaths(v, out));
  }
  return out;
}
const COMMON_KEYS = new Set(['type', 'grid_options', 'layout_options', 'visibility', 'card_mod']);
const CONDITIONS = new Set(['screen', 'state', 'numeric_state', 'user', 'and', 'or', 'not']);
const GRID_KEYS = new Set([
  'columns',
  'rows',
  'min_columns',
  'max_columns',
  'min_rows',
  'max_rows',
]);
const DOMAINS =
  'ai_task|alarm_control_panel|assist_satellite|automation|binary_sensor|button|calendar|camera|climate|conversation|cover|device_tracker|event|fan|humidifier|image|input_boolean|input_number|input_select|input_text|light|lock|media_player|notify|number|person|remote|scene|schedule|script|select|sensor|siren|sun|switch|text|timer|todo|tts|update|vacuum|water_heater|weather|zone';
const ID = new RegExp(`^(?:${DOMAINS})\\.[a-z0-9_]+$`);
const SKIP_KEYS = new Set(['perform_action', 'service']);
// any custom card but Doshy's (mushroom, button-card, auto-entities...) and card_mod: none of them is required
const FORBIDDEN = /card_mod|custom:(?!doshy-)/;

function idsIn(node: unknown, key = '', out = new Set<string>()): Set<string> {
  if (typeof node === 'string') {
    if (!SKIP_KEYS.has(key) && ID.test(node)) out.add(node);
  } else if (Array.isArray(node)) node.forEach((n) => idsIn(n, key, out));
  else if (isRec(node)) for (const [k, v] of Object.entries(node)) idsIn(v, k, out);
  return out;
}

function cardsOf(dashboard: Rec): Rec[] {
  const out: Rec[] = [];
  const walk = (cards: unknown) => {
    if (!Array.isArray(cards)) return;
    for (const c of cards) {
      if (!isRec(c)) continue;
      out.push(c);
      walk(c.cards);
      if (isRec(c.card)) walk([c.card]);
    }
  };
  for (const v of (dashboard.views as Rec[]) ?? [])
    for (const s of (v.sections as Rec[]) ?? []) walk(s.cards);
  return out;
}

function conditionProblems(list: unknown, where: string, out: string[]): void {
  if (!Array.isArray(list)) return void out.push(`${where}: visibility must be a list`);
  for (const c of list) {
    if (!isRec(c) || !CONDITIONS.has(String(c.condition)))
      out.push(`${where}: unknown condition ${JSON.stringify(c)}`);
    else if (c.condition === 'screen' && typeof c.media_query !== 'string')
      out.push(`${where}: a screen condition needs media_query`);
    else if (Array.isArray(c.conditions)) conditionProblems(c.conditions, where, out);
  }
}

/** Every problem of a dashboard, as sentences (empty = fine). `known` is the set of entity ids the home has. */
function problemsOf(dashboard: Rec, known: ReadonlySet<string>): string[] {
  const out: string[] = [];
  const views = dashboard.views;
  if (!Array.isArray(views) || !views.length) return ['no views'];
  const paths = new Set<string>();
  views.forEach((v: Rec, i) => {
    const w = `view ${i + 1} (${String(v.title)})`;
    if (v.type !== 'sections') out.push(`${w}: not a sections view`);
    if (!v.title || !v.path || !/^mdi:/.test(String(v.icon)))
      out.push(`${w}: needs title, path and an mdi icon`);
    if (paths.has(String(v.path))) out.push(`${w}: duplicate path`);
    paths.add(String(v.path));
    const max = Number(v.max_columns);
    if (!Number.isInteger(max) || max < 1 || max > 4) out.push(`${w}: max_columns must be 1 to 4`);
    for (const s of (v.sections as Rec[]) ?? []) {
      if (s.type !== 'grid') out.push(`${w}: a section is not type grid`);
      if (
        s.column_span !== undefined &&
        !(
          Number.isInteger(s.column_span) &&
          Number(s.column_span) >= 1 &&
          Number(s.column_span) <= max
        )
      )
        out.push(`${w}: column_span ${String(s.column_span)} is outside 1 to ${max}`);
      if (!Array.isArray(s.cards) || !s.cards.length) out.push(`${w}: an empty section`);
    }
  });
  // a section two columns wide has a grid twice as wide: a card of 12 columns there is half a row and would sit beside the next one (a 3D card with an empty chip card)
  for (const v of views as Rec[])
    for (const s of (v.sections as Rec[]) ?? []) {
      const cards = (s.cards as Rec[]) ?? [];
      const wide = Number(s.column_span ?? 1) > 1 || cards.some((c) => c.type === IFRAME_CARD);
      if (!wide) continue;
      for (const c of cards) {
        const columns = (c.grid_options as Rec | undefined)?.columns;
        if (Number(s.column_span ?? 1) > 1 && columns === 12)
          out.push(
            `view ${String(v.title)}: ${String(c.type)} is 12 of 24 columns in a wide section`,
          );
        if (c.type === IFRAME_CARD || cards.some((k) => k.type === IFRAME_CARD)) {
          if (columns !== 'full' && columns !== 12 && columns !== undefined)
            out.push(`view ${String(v.title)}: ${String(c.type)} shares a row with a 3D card`);
        }
      }
    }
  // one iframe per view, never more: the 3D scene is the heaviest thing a dashboard can hold
  for (const v of views as Rec[]) {
    const frames = ((v.sections as Rec[]) ?? []).flatMap((s) =>
      ((s.cards as Rec[]) ?? []).filter((c) => c.type === IFRAME_CARD),
    );
    if (frames.length > 1) out.push(`view ${String(v.title)} has ${frames.length} 3D cards`);
  }
  for (const p of navigationPaths(dashboard))
    if (!/^\/[a-z0-9-]+\/[a-z0-9-]+$/.test(p) || !paths.has(p.split('/')[2]))
      out.push(`navigation_path ${p} is not a view of this dashboard`);
  for (const card of cardsOf(dashboard)) {
    const type = String(card.type);
    const w = `${type}${typeof card.heading === 'string' ? ` "${card.heading}"` : ''}`;
    if (type.startsWith('custom:doshy-') && type !== IFRAME_CARD) {
      const spec = specs.get(type.slice('custom:'.length));
      if (!spec) out.push(`${w}: unknown Doshy card`);
      else {
        out.push(...validateConfig(spec, card).map((m) => `${w}: ${m}`));
        const keys = new Set([
          ...spec.fields.map((f) => f.key.split('.')[0]),
          'look',
          'theme',
          'performance',
          'templating',
          'height',
          'elements',
          'rules',
          'visibility',
          'tap_action',
          'hold_action',
          'double_tap_action',
          'name',
          'icon',
        ]);
        for (const k of Object.keys(card))
          if (!COMMON_KEYS.has(k) && !keys.has(k))
            out.push(`${w}: "${k}" is not an option of ${type}`);
      }
    } else if (type !== IFRAME_CARD && !BUILT_IN.has(type)) out.push(`${w}: unknown card type`);
    if (type === IFRAME_CARD) out.push(...iframeProblems(card).map((m) => `${w}: ${m}`));
    if (card.grid_options !== undefined) {
      const g = card.grid_options;
      if (
        !isRec(g) ||
        Object.entries(g).some(
          ([k, n]) =>
            !GRID_KEYS.has(k) ||
            !(Number.isInteger(n)
              ? (n as number) >= 1 && !(k.includes('columns') && (n as number) > 12)
              : (k === 'rows' && n === 'auto') || (k === 'columns' && n === 'full')),
        )
      )
        out.push(`${w}: bad grid_options ${JSON.stringify(g)}`);
    }
    if (card.visibility !== undefined) conditionProblems(card.visibility, w, out);
  }
  for (const id of idsIn(dashboard))
    if (!known.has(id)) out.push(`entity ${id} is not in the home`);
  const text = JSON.stringify(dashboard);
  if (FORBIDDEN.test(text))
    out.push(`needs a card that is not installed: ${FORBIDDEN.exec(text)?.[0]}`);
  if (/[\u2013\u2014]/.test(text)) out.push('em or en dash in the dashboard');
  return out;
}

describe('the committed dashboard', () => {
  test('home.yaml passes the real card validators, knows every entity and every card type', async () => {
    const { parse } = await load<{ parse: (s: string) => Rec }>('scripts/dashboard/yaml-parse.mjs');
    const dashboard = parse(readFileSync(join(root, 'docs/lovelace-dashboard/home.yaml'), 'utf8'));
    const known = new Set(readJson('test/fixtures/dashboard-home-ids.json') as string[]);
    expect(problemsOf(dashboard, known)).toEqual([]);
    const types = cardsOf(dashboard).map((c) => String(c.type));
    expect(types.filter((t) => t.startsWith('custom:doshy-')).length).toBeGreaterThan(30);
    expect(new Set(types).size).toBeGreaterThan(15);
    expect((dashboard.views as Rec[])[0]?.type).toBe('sections');
  });

  const committed = async (): Promise<Rec> => {
    const { parse } = await load<{ parse: (s: string) => Rec }>('scripts/dashboard/yaml-parse.mjs');
    return parse(readFileSync(join(root, 'docs/lovelace-dashboard/home.yaml'), 'utf8'));
  };
  const config = readJson('docs/lovelace-dashboard/dashboard.config.json') as {
    planRooms: Record<string, string>;
    areas: { order: string[] };
    homelab: { rackView?: string };
  };
  const framesOf = (view: Rec): Rec[] =>
    ((view.sections as Rec[]) ?? []).flatMap((s) =>
      ((s.cards as Rec[]) ?? []).filter((c) => c.type === IFRAME_CARD),
    );

  test('the tab bar is Home, the rooms in the order of the config, then Energy, People, Maintenance, Kiosk', async () => {
    const paths = ((await committed()).views as Rec[]).map((v) => String(v.path));
    expect(paths[0]).toBe('home');
    expect(paths.slice(-4)).toEqual(['energy', 'people', 'maintenance', 'kiosk']);
    const rooms = paths.slice(1, -4);
    const order = config.areas.order.map((id) => id.replaceAll('_', '-'));
    expect(rooms.length).toBeGreaterThanOrEqual(6);
    expect(rooms).toEqual(order.filter((p) => rooms.includes(p)));
  });

  test('every room view has one 3D card of its plan room, Home and the Kiosk one 3D card of the house, the Homelab one of the rack', async () => {
    const views = (await committed()).views as Rec[];
    const rackView = config.homelab.rackView ? `rack:${config.homelab.rackView}` : 'rack';
    for (const v of views.slice(1, -4)) {
      const frames = framesOf(v);
      const area = String(v.path).replaceAll('-', '_');
      const plan = config.planRooms[area];
      const expected = v.path === 'homelab' ? [rackView] : plan ? [`room:${plan}`] : [];
      expect(
        frames.map((f) => f.view),
        `${String(v.path)}`,
      ).toEqual(expected);
    }
    expect(framesOf(views[0] as Rec).map((f) => f.view)).toEqual(['3d']);
    expect(framesOf(views.at(-1) as Rec).map((f) => f.view)).toEqual(['3d']);
    expect(framesOf(views.at(-1) as Rec)[0]?.lazy).toBe(false);
  });

  test('every room has its way home and every room button of Home and the Kiosk opens a view', async () => {
    const dashboard = await committed();
    const views = dashboard.views as Rec[];
    const paths = new Set(views.map((v) => String(v.path)));
    for (const v of views.slice(1, -4)) expect(navigationPaths(v)).toContain('/doshy-home/home');
    for (const v of [views[0], views.at(-1)] as Rec[]) {
      const rooms = navigationPaths(v).map((p) => p.split('/')[2] ?? '');
      expect(rooms.length).toBeGreaterThanOrEqual(6);
      expect(rooms.every((p) => paths.has(p))).toBe(true);
    }
  });

  test('the Office view holds the dehumidifier ring with its sensors; Maintenance names the room of every item', async () => {
    const views = (await committed()).views as Rec[];
    const office = views.find((v) => v.path === 'office') as Rec;
    const ring = cardsOf({ views: [office] }).find((c) => c.type === 'custom:doshy-humidifier');
    expect(ring?.entity).toBe('humidifier.office_dehumidifier');
    expect(ring?.variant).toBe('ring');
    expect(ring?.power).toBe('sensor.office_dehumidifier_power');
    const maintenance = views.find((v) => v.path === 'maintenance') as Rec;
    const named = cardsOf({ views: [maintenance] }).flatMap((c) =>
      Array.isArray(c.entities) ? (c.entities as Rec[]) : [],
    );
    const rowNames = named.flatMap((e) => (typeof e.name === 'string' ? [e.name] : []));
    expect(rowNames.some((n) => n.startsWith('Bathroom: '))).toBe(true);
  });

  test('the Homelab view monitors the services; no camera and no button of Proxmox or TrueNAS is anywhere', async () => {
    const dashboard = await committed();
    const views = dashboard.views as Rec[];
    const lab = views.find((v) => v.path === 'homelab') as Rec;
    expect(lab.icon).toBe('mdi:server-network');
    const types = cardsOf({ views: [lab] }).map((c) => String(c.type));
    expect(types.filter((t) => t === 'custom:doshy-services').length).toBeGreaterThanOrEqual(5);
    for (const t of ['custom:doshy-gauge', 'custom:doshy-chart', 'custom:doshy-bar'])
      expect(types).toContain(t);
    const text = JSON.stringify(dashboard);
    expect(text).not.toMatch(/picture-entity|doshy-camera|"camera\./);
    expect([...idsIn(dashboard)].filter((id) => id.startsWith('button.'))).toEqual([]);
    expect(navigationPaths(views[0])).toContain('/doshy-home/homelab');
  });

  test('no ripple entity is in the committed home.yaml or home.json (hidePlatforms)', () => {
    for (const file of ['home.yaml', 'home.json'])
      expect(readFileSync(join(root, 'docs/lovelace-dashboard', file), 'utf8')).not.toMatch(
        /ripple/i,
      );
  });

  test('the list of known ids holds ids only (no values, no tokens, no addresses)', () => {
    const ids = readJson('test/fixtures/dashboard-home-ids.json') as unknown[];
    expect(ids.every((i) => typeof i === 'string' && ID.test(i))).toBe(true);
    expect(JSON.stringify(ids)).not.toMatch(/\d+\.\d+\.\d+\.\d+|token|https?:/i);
  });
});

describe('the generator for any home', () => {
  type Fixture = {
    areas: { id: string; name: string }[];
    entityArea: Record<string, string>;
    entries: { id: string; category?: string }[];
  };
  const fixture = readJson('test/fixtures/dashboard-synthetic-home.json') as Fixture;
  const known = new Set(fixture.entries.map((e) => e.id));

  const make = async (
    options: {
      energyDashboard?: boolean;
      look?: string | null;
      entries?: Fixture['entries'];
      cards3d?: boolean;
    } = {},
  ) => {
    const model = await load<{
      buildHome: (e: unknown[], o: Rec) => unknown;
      entriesFromIds: (l: unknown[]) => Rec[];
    }>('scripts/dashboard/model.mjs');
    const build = await load<{ buildDashboard: (h: unknown, o: Rec) => Rec }>(
      'scripts/dashboard/build.mjs',
    );
    const source = options.entries ?? fixture.entries;
    const entries = model
      .entriesFromIds(source)
      .map((e, i) => ({ ...e, category: source[i]?.category ?? null }));
    const home = model.buildHome(entries, {
      areas: fixture.areas,
      entityArea: fixture.entityArea,
      energyDashboard: options.energyDashboard,
      planRooms: {
        living_room: 'Living & kitchen',
        kitchen: 'Living & kitchen',
        bedroom: 'Bedroom',
      },
    });
    const dashboard = build.buildDashboard(home, {
      look: options.look ?? null,
      cards3d: options.cards3d,
    });
    // comment keys ("# ...") are text for the YAML file, not settings
    return JSON.parse(
      JSON.stringify(dashboard, (k, v) => (k.startsWith('# ') ? undefined : v)),
    ) as Rec;
  };

  test.each([
    ['without the Energy dashboard', {}],
    ['with the Energy dashboard', { energyDashboard: true }],
    ['with a Look on every card', { look: 'aurora' }],
    ['with the 3D cards', { cards3d: true }],
  ])('a made up home %s makes a dashboard every card validator accepts', async (_name, options) => {
    expect(problemsOf(await make(options), known)).toEqual([]);
  });

  test('a home with a single light makes a valid, small dashboard', async () => {
    const entries = [{ id: 'light.lamp' }];
    const dashboard = await make({ entries });
    expect(problemsOf(dashboard, new Set(['light.lamp']))).toEqual([]);
  });

  test('a home with nothing in it makes no dashboard views that fail the rules', async () => {
    const dashboard = await make({ entries: [] });
    const views = dashboard.views as Rec[];
    expect(views.every((v) => (v.sections as unknown[]).length > 0)).toBe(true);
  });

  test('a homelab (Proxmox with twin config entries, TrueNAS, UniFi gear, SLZB, UPS) makes a dashboard every card validator accepts', async () => {
    const homelab = readJson('test/fixtures/dashboard-synthetic-homelab.json') as {
      states: { entity_id: string }[];
      registry: { entities: unknown[]; devices: unknown[] };
    };
    const model = await load<{
      buildHome: (e: unknown[], o: Rec) => unknown;
      entriesFromStates: (s: unknown[], r: unknown[]) => unknown[];
    }>('scripts/dashboard/model.mjs');
    const build = await load<{ buildDashboard: (h: unknown, o: Rec) => Rec }>(
      'scripts/dashboard/build.mjs',
    );
    const home = model.buildHome(
      model.entriesFromStates(homelab.states, homelab.registry.entities),
      {
        areas: [{ id: 'homelab', name: 'Homelab' }],
        entityArea: { 'light.rack_light': 'homelab' },
        devices: homelab.registry.devices,
        homelab: {
          hosts: { thor: { name: 'Thor', where: 'in the rack' } },
          truenas: { name: 'Nasty' },
        },
      },
    );
    const dashboard = JSON.parse(
      JSON.stringify(build.buildDashboard(home, {}), (k, v) =>
        k.startsWith('# ') ? undefined : v,
      ),
    ) as Rec;
    expect((dashboard.views as Rec[]).map((v) => v.path)).toContain('homelab');
    expect(problemsOf(dashboard, new Set(homelab.states.map((s) => s.entity_id)))).toEqual([]);
  });
});
