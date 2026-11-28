import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeHaState } from '@test/features/devices/domain/ha-state.fixture';
import {
  makeItem,
  makeOpening,
  makePlan,
  makeRoom,
} from '@test/features/plans/domain/plan.fixture';
import {
  CHIPS,
  buildGroups,
  flatten,
  linkTarget,
  mapAllDevices,
  nameOf,
  placeMarker,
  rowHeight,
  visibleRows,
  type Group,
  type Row,
} from '@/features/devices/domain/entity-browser-model.utils';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { Plan } from '@/features/plans/domain/plan.model';

type Patch = (type: 'item' | 'opening' | 'room', id: string, p: Record<string, unknown>) => void;
type PlanStore = {
  plan: Plan;
  sel: { type: string; id: string } | null;
  patch: Patch;
  setPlan: (p: Plan) => void;
  addItem: (kind: string, x: number, y: number) => void;
};

// the real store pulls in the whole plan editor; this keeps the three actions the model calls
vi.mock('@/features/plans/application/plans.store', async () => {
  const { create } = await import('zustand');
  const KEY = { item: 'items', opening: 'openings', room: 'rooms' } as const;
  const useStore = create<PlanStore>((set) => ({
    plan: { walls: [], openings: [], rooms: [], items: [] },
    sel: null,
    patch: (type, id, p) =>
      set((s) => ({
        plan: {
          ...s.plan,
          [KEY[type]]: s.plan[KEY[type]].map((o: { id: string }) =>
            o.id === id ? { ...o, ...p } : o,
          ),
        },
      })),
    setPlan: (plan) => set({ plan }),
    addItem: (kind, x, y) =>
      set((s) => ({
        plan: { ...s.plan, items: [...s.plan.items, makeItem({ id: 'added', kind, x, y })] },
        sel: { type: 'item', id: 'added' },
      })),
  }));
  return { useStore };
});

const { useStore } = await import('@/features/plans/application/plans.store');

const kitchen = makeRoom({ id: 'k', name: 'Kitchen', areas: ['kitchen'] });
const nook = makeRoom({ id: 'n', name: 'Nook', parent: 'k', areas: ['nook'] });
const living = makeRoom({ id: 'l', name: 'Living', areas: ['living'] });
const plan = makePlan({ rooms: [kitchen, nook, living] });

const list = (...states: HAState[]) => Object.fromEntries(states.map((s) => [s.entity_id, s]));
const ent = (id: string, state = 'off', name?: string) =>
  makeHaState(id, state, name ? { friendly_name: name } : {});

const states = list(
  ent('light.k_b', 'on', 'B lamp'),
  ent('switch.k_a', 'off', 'A switch'),
  ent('sensor.k_temp', '20', 'Kitchen temp'),
  ent('light.nook1', 'on', 'Nook light'),
  ent('light.l1', 'off', 'Sofa light'),
  ent('light.garage1', 'off', 'Garage light'),
  ent('light.loose', 'off', 'Loose light'),
  ent('light.ghost', 'off', 'Ghost light'),
);
const entityArea: Record<string, string | null> = {
  'light.k_b': 'kitchen',
  'switch.k_a': 'kitchen',
  'sensor.k_temp': 'kitchen',
  'light.nook1': 'nook',
  'light.l1': 'living',
  'light.garage1': 'garage',
  'light.loose': null,
  'light.ghost': 'gone',
};
const areas = [
  { id: 'kitchen', name: 'Kitchen' },
  { id: 'nook', name: 'Nook' },
  { id: 'living', name: 'Living' },
  { id: 'garage', name: 'Garage' },
];
const base = { plan, states, entityArea, areas, q: '', chips: [], diag: false };
const byKey = (groups: Group[]) => Object.fromEntries(groups.map((g) => [g.key, g]));

beforeEach(() => useStore.setState({ plan: makePlan(), sel: null }));

describe('nameOf', () => {
  it('is the friendly name, else the id', () => {
    expect(nameOf('light.k_b', states)).toBe('B lamp');
    expect(nameOf('light.unknown', states)).toBe('light.unknown');
    expect(nameOf('light.x', list(ent('light.x')))).toBe('light.x');
  });
});

describe('CHIPS', () => {
  it('ends with the catch all', () => {
    expect(CHIPS.at(-1)).toBe('other');
    expect(CHIPS).toContain('light');
  });
});

describe('buildGroups', () => {
  it('lists rooms in plan order, then unmatched areas, then entities without an area', () => {
    const groups = buildGroups(base);
    expect(groups.map((g) => g.key)).toEqual(['room:k', 'room:l', 'area:garage', 'none']);
    expect(groups.map((g) => g.tag)).toEqual(['Room', 'Room', 'HA area', 'Unassigned']);
    expect(groups.map((g) => g.label)).toEqual(['Kitchen', 'Living', 'Garage', 'No area']);
    expect(groups.map((g) => g.roomId)).toEqual(['k', 'l', undefined, undefined]);
  });

  it('gives an alcove entity to its parent room', () => {
    expect(byKey(buildGroups(base))['room:k'].all).toContain('light.nook1');
  });

  it('puts unknown or missing areas under "No area"', () => {
    expect(byKey(buildGroups(base)).none.all.sort()).toEqual(['light.ghost', 'light.loose']);
  });

  it('hides diagnostics domains until asked', () => {
    const kit = byKey(buildGroups(base))['room:k'];
    expect(kit.all).toContain('sensor.k_temp');
    expect(kit.shown).not.toContain('sensor.k_temp');
    expect(byKey(buildGroups({ ...base, diag: true }))['room:k'].shown).toContain('sensor.k_temp');
  });

  it('sorts toggleable first, then by name', () => {
    const kit = byKey(buildGroups({ ...base, diag: true }))['room:k'];
    expect(kit.shown).toEqual(['switch.k_a', 'light.k_b', 'light.nook1', 'sensor.k_temp']);
  });

  it('counts the active ones among all, not only shown', () => {
    expect(byKey(buildGroups(base))['room:k'].on).toBe(2);
    expect(byKey(buildGroups(base))['room:l'].on).toBe(0);
  });

  it('keeps empty groups when nothing filters', () => {
    const groups = buildGroups({ ...base, areas: [], entityArea: {}, states: {} });
    expect(groups.map((g) => g.key)).toEqual(['room:k', 'room:l']);
    expect(groups.every((g) => g.all.length === 0)).toBe(true);
  });

  it('does not make a group for an unmatched area without entities', () => {
    const groups = buildGroups({ ...base, areas: [...areas, { id: 'attic', name: 'Attic' }] });
    expect(groups.map((g) => g.key)).not.toContain('area:attic');
  });

  it('searches every word in the id and the name, and drops empty groups', () => {
    const groups = buildGroups({ ...base, q: '  SOFA  light ' });
    expect(groups.map((g) => g.key)).toEqual(['room:l']);
    expect(groups[0].shown).toEqual(['light.l1']);
  });

  it('a search reaches diagnostics domains', () => {
    const groups = buildGroups({ ...base, q: 'temp' });
    expect(groups.map((g) => g.shown)).toEqual([['sensor.k_temp']]);
  });

  it('a search matches the entity id too', () => {
    expect(buildGroups({ ...base, q: 'k_a' })[0].shown).toEqual(['switch.k_a']);
  });

  it('a chip keeps its domain and shows its diagnostics', () => {
    const groups = buildGroups({ ...base, chips: ['sensor'] });
    expect(groups.map((g) => g.shown)).toEqual([['sensor.k_temp']]);
  });

  it('several chips add up', () => {
    const groups = buildGroups({ ...base, chips: ['switch', 'media_player'] });
    expect(groups.map((g) => g.shown)).toEqual([['switch.k_a']]);
  });

  it('the other chip takes domains without their own chip, but not diagnostics', () => {
    const odd = { ...states, ...list(ent('fan.k_fan', 'off', 'Fan'), ent('select.k_sel', 'a')) };
    const groups = buildGroups({
      ...base,
      states: odd,
      entityArea: { ...entityArea, 'fan.k_fan': 'kitchen', 'select.k_sel': 'kitchen' },
      chips: ['other'],
    });
    expect(groups.map((g) => g.shown)).toEqual([['fan.k_fan']]);
  });

  it('a chip and a search both have to match', () => {
    const groups = buildGroups({ ...base, chips: ['switch'], q: 'lamp' });
    expect(groups).toEqual([]);
  });
});

describe('flatten', () => {
  const g = (key: string, roomId: string | undefined, shown: string[]): Group => ({
    key,
    label: key,
    tag: '',
    roomId,
    all: shown,
    shown,
    on: 0,
  });
  const groups = [g('room:k', 'k', ['a', 'b']), g('none', undefined, ['c'])];
  const height = (r: Row) => (r.t === 'head' ? 10 : 1);

  it('opens room groups and closes the long tail by default', () => {
    const { rows, offsets, total } = flatten(groups, {}, false, height);
    expect(rows.map((r) => (r.t === 'head' ? `h:${r.g.key}:${r.collapsed}` : `e:${r.id}`))).toEqual(
      ['h:room:k:false', 'e:a', 'e:b', 'h:none:true'],
    );
    expect(offsets).toEqual([0, 10, 11, 12]);
    expect(total).toBe(22);
  });

  it('follows the collapsed map', () => {
    const { rows } = flatten(groups, { 'room:k': true, none: false }, false, height);
    expect(rows.map((r) => r.t)).toEqual(['head', 'head', 'ent']);
  });

  it('opens everything while searching', () => {
    const { rows } = flatten(groups, { 'room:k': true }, true, height);
    expect(rows).toHaveLength(5);
  });

  it('is empty without groups', () => {
    expect(flatten([], {}, false, height)).toEqual({ rows: [], offsets: [], total: 0 });
  });
});

describe('rowHeight', () => {
  const head: Row = {
    t: 'head',
    g: { key: 'k', label: '', tag: '', all: [], shown: [], on: 0 },
    collapsed: false,
  };
  const row: Row = { t: 'ent', id: 'light.a', g: head.g };

  it('differs for heads and entities', () => {
    expect(rowHeight(head, false, null)).toBe(38);
    expect(rowHeight(row, false, null)).toBe(54);
  });

  it('is taller on a finger sized layout', () => {
    expect(rowHeight(head, true, null)).toBe(52);
    expect(rowHeight(row, true, null)).toBe(68);
  });

  it('unfolds the tapped entity only on a finger sized layout', () => {
    expect(rowHeight(row, true, 'light.a')).toBe(128);
    expect(rowHeight(row, true, 'light.b')).toBe(68);
    expect(rowHeight(row, false, 'light.a')).toBe(54);
  });
});

describe('visibleRows', () => {
  const g: Group = { key: 'k', label: '', tag: '', all: [], shown: [], on: 0 };
  const rows: Row[] = Array.from({ length: 100 }, (_, i) => ({ t: 'ent', id: `e${i}`, g }));
  const height = () => 10;
  const offsets = rows.map((_, i) => i * 10);
  const ids = (slice: Row[]) => slice.map((r) => (r.t === 'ent' ? r.id : ''));

  it('starts at the top with a window below the viewport', () => {
    const { first, slice } = visibleRows(rows, offsets, height, 0, 50);
    expect(first).toBe(0);
    expect(ids(slice)).toEqual(ids(rows.slice(0, 11)));
  });

  it('keeps an overscan above and below the viewport', () => {
    const { first, slice } = visibleRows(rows, offsets, height, 500, 50);
    expect(first).toBe(44);
    expect(slice[0]).toBe(rows[44]);
    expect(slice.at(-1)).toBe(rows[60]);
  });

  it('stops at the last row', () => {
    const { first, slice } = visibleRows(rows, offsets, height, 990, 50);
    expect(first).toBe(93);
    expect(slice.at(-1)).toBe(rows[99]);
  });

  it('copes with no rows', () => {
    expect(visibleRows([], [], height, 0, 100)).toEqual({ first: 0, slice: [] });
  });
});

describe('linkTarget', () => {
  const item = makeItem({ id: 'i1', entity: 'light.a' });
  const opening = makeOpening({ id: 'o1', entity: 'binary_sensor.door' });
  const room = makeRoom({ id: 'r1', tempEntity: 'sensor.t' });
  const full = makePlan({ items: [item], openings: [opening], rooms: [room] });
  const none = makeHaState('x.y');

  beforeEach(() => useStore.setState({ plan: full }));

  it('is null without a selection or a target', () => {
    expect(linkTarget(null, full, 'light.a', none)).toBeNull();
    expect(linkTarget({ type: 'item', id: 'nope' }, full, 'light.a', none)).toBeNull();
    expect(linkTarget({ type: 'opening', id: 'nope' }, full, 'cover.a', none)).toBeNull();
    expect(linkTarget({ type: 'room', id: 'nope' }, full, 'climate.a', none)).toBeNull();
    expect(linkTarget({ type: 'wall', id: 'w' }, full, 'climate.a', none)).toBeNull();
  });

  it('links an item to any entity and reports when it already is', () => {
    const t = linkTarget({ type: 'item', id: 'i1' }, full, 'light.b', none);
    expect(t?.current).toBe(false);
    expect(linkTarget({ type: 'item', id: 'i1' }, full, 'light.a', none)?.current).toBe(true);
    t?.apply();
    expect(useStore.getState().plan.items[0].entity).toBe('light.b');
  });

  it('links an opening only to a contact, cover or sensor', () => {
    const sel = { type: 'opening', id: 'o1' } as const;
    for (const ok of ['binary_sensor.d', 'cover.d', 'sensor.d'])
      expect(linkTarget(sel, full, ok, none)).not.toBeNull();
    expect(linkTarget(sel, full, 'light.d', none)).toBeNull();
    expect(linkTarget(sel, full, 'binary_sensor.door', none)?.current).toBe(true);
    linkTarget(sel, full, 'cover.d', none)?.apply();
    expect(useStore.getState().plan.openings[0].entity).toBe('cover.d');
  });

  it('links a room to a climate or a temperature sensor', () => {
    const sel = { type: 'room', id: 'r1' } as const;
    expect(linkTarget(sel, full, 'climate.a', none)).not.toBeNull();
    const byClass = makeHaState('sensor.a', '20', { device_class: 'temperature' });
    expect(linkTarget(sel, full, 'sensor.a', byClass)).not.toBeNull();
    const byUnit = makeHaState('sensor.a', '20', { unit_of_measurement: '°C' });
    expect(linkTarget(sel, full, 'sensor.a', byUnit)).not.toBeNull();
    const plainUnit = makeHaState('sensor.a', '20', { unit_of_measurement: 'F' });
    expect(linkTarget(sel, full, 'sensor.a', plainUnit)).not.toBeNull();
  });

  it('refuses a room link for other entities', () => {
    const sel = { type: 'room', id: 'r1' } as const;
    expect(linkTarget(sel, full, 'light.a', none)).toBeNull();
    expect(linkTarget(sel, full, 'sensor.a', undefined)).toBeNull();
    expect(
      linkTarget(sel, full, 'sensor.a', makeHaState('sensor.a', '5', { unit_of_measurement: 'W' })),
    ).toBeNull();
  });

  it('reports the current room temperature entity and applies a new one', () => {
    const sel = { type: 'room', id: 'r1' } as const;
    expect(
      linkTarget(
        sel,
        full,
        'sensor.t',
        makeHaState('sensor.t', '1', { device_class: 'temperature' }),
      )?.current,
    ).toBe(true);
    linkTarget(sel, full, 'climate.a', none)?.apply();
    expect(useStore.getState().plan.rooms[0].tempEntity).toBe('climate.a');
  });
});

describe('mapAllDevices', () => {
  it('adds one marker per placement, inside the plan, without touching the rest', () => {
    useStore.setState({ plan: makePlan({ items: [makeItem({ id: 'keep' })] }) });
    mapAllDevices([
      { entity: 'light.a', roomId: 'r1', x: 1, y: 2 },
      { entity: 'media_player.echo_dot_kitchen', roomId: 'r1', x: 3, y: 4 },
      { entity: 'media_player.tv', roomId: 'r1', x: 5, y: 6 },
    ]);
    const items = useStore.getState().plan.items;
    expect(items.map((i) => i.id)[0]).toBe('keep');
    expect(items.slice(1).map((i) => [i.kind, i.entity, i.x, i.y, i.rot])).toEqual([
      ['marker', 'light.a', 1, 2, 0],
      ['echo_dot', 'media_player.echo_dot_kitchen', 3, 4, 0],
      ['marker', 'media_player.tv', 5, 6, 0],
    ]);
    expect(new Set(items.map((i) => i.id)).size).toBe(4);
    expect(items[1].w).toBeGreaterThan(0);
  });

  it('adds nothing for no placements', () => {
    mapAllDevices([]);
    expect(useStore.getState().plan.items).toEqual([]);
  });
});

describe('placeMarker', () => {
  it('drops a marker in the middle of the room and links it', () => {
    const room = makeRoom({ x: 2, y: 4, w: 4, h: 2 });
    placeMarker(room, 'light.a');
    const [added] = useStore.getState().plan.items;
    expect(added).toMatchObject({ kind: 'marker', x: 4, y: 5, entity: 'light.a' });
  });

  it('uses the echo piece for an Echo speaker', () => {
    placeMarker(makeRoom(), 'media_player.echo_dot_hall');
    expect(useStore.getState().plan.items[0].kind).toBe('echo_dot');
  });

  it('does not link when nothing got selected', () => {
    const { addItem } = useStore.getState();
    useStore.setState({ addItem: () => undefined });
    placeMarker(makeRoom(), 'light.a');
    expect(useStore.getState().plan.items).toEqual([]);
    useStore.setState({ addItem });
  });
});
