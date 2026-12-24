import { describe, expect, it } from 'vitest';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { Item, Plan } from '@/features/plans/domain/plan.model';
import { syncMounts } from '@/features/racks/domain/rack-layout.utils';
import { linkedEntityIds } from '@/features/racks/domain/rack-import.utils';
import { diffPlan } from '@/features/twin-sync/domain/twin-diff.utils';
import type { Finding, FixAction } from '@/features/twin-sync/domain/twin-finding.model';
import { applyActions } from '@/features/twin-sync/domain/twin-fixes.utils';
import { NOW, state } from '@test/features/twin-sync/twin-house.fixture';
import { emptyPlan, gearItem, rackItem } from './rack-core.fixture';
import { REGISTRY, STATES } from './rack-import.fixture';

const RACK = 'rk_cab_42u_800x1000';
const DOOR = 'binary_sensor.rack_door';
const door = (open: boolean, minutes: number): HAState =>
  state(DOOR, open ? 'on' : 'off', { device_class: 'door' }, minutes);
const statesOf = (extra: HAState[] = []): Record<string, HAState> =>
  Object.fromEntries([...STATES, ...extra].map((s) => [s.entity_id, s]));

const planOf = (items: Item[]): Plan => syncMounts(emptyPlan(items));
const main = (over: Partial<Item> = {}) =>
  rackItem('r', RACK, 2, 3, 0, { gear: { label: 'Main rack' }, ...over });
const diff = (plan: Plan, states = statesOf()) =>
  diffPlan({ plan, states, registry: REGISTRY, now: NOW });
const apply = (plan: Plan, actions: FixAction[]) =>
  applyActions(plan, actions, { today: '2026-12-01', newId: () => 'new1' });
const unracked = (plan: Plan, states?: Record<string, HAState>): Finding[] =>
  diff(plan, states).findings.filter((f) => f.kind === 'rack-unracked');
const fixOf = (f: Finding): FixAction[] => f.fixes.map((x) => x.action);

describe('rack-unracked', () => {
  it('lists the homelab devices no rack holds, one note each, never a weak guess', () => {
    const found = unracked(planOf([main()]));
    expect(found.map((f) => f.id).sort()).toEqual([
      'rack-unracked:dev:d_labplug',
      'rack-unracked:dev:d_pdu',
      'rack-unracked:dev:d_udm',
    ]);
    const udm = found.find((f) => f.id === 'rack-unracked:dev:d_udm') as Finding;
    expect(udm).toMatchObject({
      severity: 'note',
      category: 'coverage',
      title: 'UniFi Dream Machine Pro is not in a rack',
      entity: 'device_tracker.dream_machine_professional',
    });
    expect(udm.detail).toBe(
      'Home Assistant has it in the Homelab area: UniFi Dream Machine Pro, 1U router. In a rack the plan shows whether it is up.',
    );
    expect(udm.fixes).toHaveLength(1);
    expect(udm.fixes[0]).toMatchObject({ id: 'add-to-rack', label: 'Add to rack', bulk: true });
  });

  it('is not scored: the health parts do not change', () => {
    const lone = diff(planOf([main()]));
    expect(lone.findings.some((f) => f.kind === 'rack-unracked')).toBe(true);
    expect(lone.health.parts.find((p) => p.id === 'coverage')?.text ?? '').not.toMatch(/rack/);
  });

  it('has no fix when the plan has no rack, and says to add one', () => {
    const found = unracked(planOf([]));
    expect(found).toHaveLength(3);
    for (const f of found) {
      expect(f.fixes).toEqual([]);
      expect(f.detail).toContain('Add a rack from the catalog');
    }
  });

  it('skips a device the plan already links, even as an extra entity', () => {
    const plan = planOf([
      main(),
      gearItem(
        'u',
        'rg_router_1u',
        { rack: 'r', u: 42 },
        { entity: 'device_tracker.dream_machine_professional' },
      ),
      gearItem(
        'p',
        'rg_pdu_1u_8',
        { rack: 'r', u: 40 },
        { entities: ['sensor.usp_pdu_pro_total_power'] },
      ),
    ]);
    expect(unracked(plan).map((f) => f.id)).toEqual(['rack-unracked:dev:d_labplug']);
  });

  it('stays quiet without a homelab like area', () => {
    const registry = {
      ...REGISTRY,
      areas: REGISTRY.areas.map((a, n) => ({ ...a, name: `Zone ${n}` })),
    };
    const out = diffPlan({ plan: planOf([main()]), states: statesOf(), registry, now: NOW });
    expect(out.findings.some((f) => f.kind === 'rack-unracked')).toBe(false);
  });

  it('the fix mounts the device with its entities and label in one pass, and a second run adds nothing', () => {
    const plan = planOf([main()]);
    const f = unracked(plan).find((x) => x.id === 'rack-unracked:dev:d_udm') as Finding;
    const once = apply(plan, fixOf(f));
    const added = once.items.filter((i) => i.id !== 'r');
    expect(added).toHaveLength(1);
    expect(added[0]).toMatchObject({
      kind: 'rg_router_1u',
      entity: 'device_tracker.dream_machine_professional',
      gear: { label: 'UniFi Dream Machine Pro' },
      mount: { rack: 'r', u: 42 },
    });
    expect(added[0].entities?.length).toBeGreaterThan(0);
    expect(apply(once, fixOf(f))).toBe(once);
    expect(unracked(once).map((x) => x.id)).not.toContain(f.id);
  });

  it('fixes all of them in one pass, top down, each in the roomiest rack', () => {
    const full: Item[] = Array.from({ length: 10 }, (_, k) =>
      gearItem(`f${k}`, 'rg_server_4u', { rack: 'busy', u: 1 + k * 4 }),
    );
    const plan = planOf([
      rackItem('busy', RACK, 5, 3, 0, { gear: { label: 'Busy' } }),
      main(),
      ...full,
    ]);
    const found = unracked(plan);
    const next = apply(plan, found.flatMap(fixOf));
    const mounted = next.items.filter((i) => i.mount && !/^f\d$/.test(i.id)); // the fixture's own ids (a random new id may start with f)
    expect(mounted).toHaveLength(3);
    expect(mounted.every((i) => i.mount?.rack === 'r')).toBe(true);
    expect(new Set(mounted.map((i) => i.mount?.u)).size).toBe(3);
    expect(linkedEntityIds(next).has('device_tracker.dream_machine_professional')).toBe(true);
  });

  it('leaves the plan alone when no rack has room', () => {
    const full: Item[] = Array.from({ length: 42 }, (_, k) =>
      gearItem(`f${k}`, 'rg_blank_1u', { rack: 'r', u: 1 + k }),
    );
    const plan = planOf([main(), ...full]);
    const f = unracked(plan)[0];
    expect(apply(plan, fixOf(f))).toEqual(plan);
  });

  it('can be snoozed and ignored through the twin prefs', () => {
    const plan = planOf([main()]);
    const id = 'rack-unracked:dev:d_udm';
    const snoozed = diff(apply(plan, [{ type: 'snooze', ids: [id], days: 7 }]));
    expect(snoozed.findings.some((f) => f.id === id)).toBe(false);
    expect(snoozed.quiet.some((f) => f.id === id)).toBe(true);
    const ignored = diff(apply(plan, [{ type: 'ignore', ids: [id] }]));
    expect(ignored.quiet.some((f) => f.id === id)).toBe(true);
  });
});

describe('rack-door-open', () => {
  const doorPlan = (rack: Partial<Item['rack']> = {}) =>
    planOf([main({ rack: { door: DOOR, ...rack } })]);
  const found = (plan: Plan, states: Record<string, HAState>) =>
    diff(plan, states).findings.filter((f) => f.kind === 'rack-door-open');

  it('fires after ten minutes open and says which rack, with no fix button', () => {
    const [f] = found(doorPlan(), statesOf([door(true, 15)]));
    expect(f).toMatchObject({
      id: 'rack-door-open:r',
      severity: 'note',
      rackId: 'r',
      itemId: 'r',
      entity: DOOR,
      title: 'The rack door has been open for more than 10 minutes',
      fixes: [],
    });
    expect(f.detail).toContain('The door of Main rack is open for 15 min');
  });

  it('waits for the limit, the rack own limit and a closed door', () => {
    expect(found(doorPlan(), statesOf([door(true, 9)]))).toHaveLength(0);
    expect(found(doorPlan({ alertMin: 30 }), statesOf([door(true, 20)]))).toHaveLength(0);
    expect(found(doorPlan(), statesOf([door(false, 90)]))).toHaveLength(0);
    const [f] = found(doorPlan({ alertMin: 30 }), statesOf([door(true, 40)]));
    expect(f.title).toBe('The rack door has been open for more than 30 minutes');
  });

  it('is silent for a rack without a door contact or with an unavailable one', () => {
    expect(found(planOf([main()]), statesOf([door(true, 60)]))).toHaveLength(0);
    expect(found(doorPlan(), statesOf([state(DOOR, 'unavailable', {}, 60)]))).toHaveLength(0);
  });

  it('names the rear door and snoozes or ignores through the prefs', () => {
    const plan = planOf([main({ rack: { rearDoor: DOOR } })]);
    const states = statesOf([door(true, 20)]);
    expect(found(plan, states)[0].detail).toContain('The rear door of Main rack');
    const quiet = diff(
      apply(plan, [{ type: 'snooze', ids: ['rack-door-open:r'], days: 7 }]),
      states,
    );
    expect(quiet.findings.some((f) => f.kind === 'rack-door-open')).toBe(false);
    expect(quiet.quiet.some((f) => f.id === 'rack-door-open:r')).toBe(true);
  });
});

describe('links of rack devices in Twin health', () => {
  const plan = planOf([
    main({ rack: { door: 'binary_sensor.rack_door_gone' } }),
    gearItem(
      'pdu',
      'rg_pdu_1u_8',
      { rack: 'r', u: 40 },
      {
        entity: 'sensor.usp_pdu_pro_total_pwr_gone',
        entities: ['sensor.usp_pdu_pro_outlet_1_power_gone'],
        gear: { label: 'PDU 1' },
      },
    ),
  ]);
  const gone = () =>
    diff(plan).findings.filter((f) => f.kind === 'missing-entity' || f.kind === 'unavailable');

  it('names the device and its rack, and the rack door', () => {
    const titles = gone().map((f) => f.title);
    expect(titles).toContain('PDU 1 in Main rack is linked to something that is gone');
    expect(titles).toContain('The door of Main rack is linked to something that is gone');
    expect(titles.filter((t) => t.startsWith('PDU 1 in Main rack'))).toHaveLength(2);
  });

  it('unbinds an extra entity and a door contact, and relinks an extra one', () => {
    const extra = gone().find(
      (f) => f.entity === 'sensor.usp_pdu_pro_outlet_1_power_gone',
    ) as Finding;
    const unbound = apply(plan, [extra.fixes.find((x) => x.id === 'unbind')!.action]);
    expect(unbound.items.find((i) => i.id === 'pdu')?.entities).toBeUndefined();
    const doorF = gone().find((f) => f.entity === 'binary_sensor.rack_door_gone') as Finding;
    const noDoor = apply(plan, [doorF.fixes.find((x) => x.id === 'unbind')!.action]);
    expect(noDoor.items.find((i) => i.id === 'r')?.rack).toBeUndefined();
    const relink = extra.fixes.find((x) => x.id.startsWith('relink'));
    expect(relink).toBeDefined();
    const action = relink!.action;
    const relinked = apply(plan, [action]);
    expect(relinked.items.find((i) => i.id === 'pdu')?.entities).toEqual([
      action.type === 'relink' ? action.entity : '',
    ]);
  });

  it('relinks a door contact to another open and closed sensor', () => {
    const states = statesOf([door(false, 5)]);
    const f = diff(plan, states).findings.find(
      (x) => x.entity === 'binary_sensor.rack_door_gone',
    ) as Finding;
    const relink = f.fixes.find((x) => x.id.startsWith('relink'));
    expect(relink?.action).toMatchObject({ type: 'relink', entity: DOOR });
    const next = apply(plan, [relink!.action]);
    expect(next.items.find((i) => i.id === 'r')?.rack?.door).toBe(DOOR);
  });
});

describe('rack-service-down', () => {
  const ZORAXY = 'binary_sensor.zoraxy_status';
  const plan = planOf([
    main(),
    gearItem(
      'thor',
      'rg_server_2u',
      { rack: 'r', u: 38 },
      {
        gear: { label: 'Thor' },
        services: [
          { label: 'Zoraxy', kind: 'container', entity: ZORAXY },
          { label: 'Docker', kind: 'container', entity: 'binary_sensor.docker_status' },
        ],
      },
    ),
  ]);
  const found = (states: HAState[]) =>
    diff(plan, statesOf(states)).findings.filter((f) => f.kind === 'rack-service-down');

  it('says which service is stopped, on which device and in which rack, with no fix button', () => {
    const [f] = found([
      state(ZORAXY, 'off', { device_class: 'running' }, 5),
      state('binary_sensor.docker_status', 'on', { device_class: 'running' }, 5),
    ]);
    expect(f).toMatchObject({
      id: 'rack-service-down:thor:zoraxy',
      severity: 'warning',
      title: 'Zoraxy is stopped',
      itemId: 'thor',
      rackId: 'r',
      entity: ZORAXY,
      fixes: [],
    });
    expect(f.detail).toContain('Thor in Main rack');
  });

  it('stays quiet for running, unavailable and missing services (only a stopped one is a finding)', () => {
    expect(
      found([
        state(ZORAXY, 'on', { device_class: 'running' }, 5),
        state('binary_sensor.docker_status', 'unavailable', {}, 5),
      ]),
    ).toEqual([]);
    expect(found([])).toEqual([]);
  });
});
