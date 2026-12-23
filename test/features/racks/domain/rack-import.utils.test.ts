import { describe, expect, it } from 'vitest';
import {
  buildCandidates,
  linkedEntityIds,
  planImport,
  type FirstFree,
  type ImportCandidate,
} from '@/features/racks/domain/rack-import.utils';
import type { Item } from '@/features/plans/domain/plan.model';
import { REGISTRY, STATES, st } from '@test/features/racks/domain/rack-import.fixture';

const candidates = buildCandidates(STATES, REGISTRY);
const by = (key: string): ImportCandidate => {
  const c = candidates.find((x) => x.key === key);
  if (!c) throw new Error(`no candidate ${key}`);
  return c;
};

/** The lead's fit, as a pure fake: the top most free spot of a 12 U rack, leaving out what this run already placed. */
const fit =
  (cap: number): FirstFree =>
  (size, _width, placed) => {
    if (size === 0) return { u: 0 };
    const used = new Set(placed.flatMap((p) => Array.from({ length: p.size }, (_, i) => p.u + i)));
    for (let u = cap - size + 1; u >= 1; u--)
      if (Array.from({ length: size }, (_, i) => u + i).every((r) => !used.has(r))) return { u };
    return null;
  };

const KEYS = {
  router: 'dev:d_udm',
  switch: 'stem:usw_24_poe',
  nas: 'stem:truenas',
  ups: 'stem:ups',
};
const pick = (...keys: string[]) => keys.map((key) => ({ key }));

describe('buildCandidates: grouping', () => {
  it('offers one candidate per device and none for lights, people, weather or plain sensors', () => {
    expect(candidates.map((c) => c.key).sort()).toEqual([
      'dev:d_fan',
      'dev:d_garage',
      'dev:d_labplug',
      'dev:d_pdu',
      'dev:d_udm',
      'stem:pi_hole',
      'stem:pve',
      'stem:slzb_06p10',
      'stem:truenas',
      'stem:ubuntu_server',
      'stem:ups',
      'stem:usw_24_poe',
    ]);
  });

  it('groups by registry device, else by the stem of the entity id', () => {
    const udm = by('dev:d_udm');
    expect([udm.primary, ...udm.extras, ...udm.unlinked]).toHaveLength(8);
    expect(by('stem:truenas').primary).toBe('device_tracker.truenas_installer');
    expect(by('stem:pi_hole').unlinked).toContain('sensor.pi_hole_ads_blocked_today');
  });

  it('still finds the gear without a registry, by the stem', () => {
    const bare = buildCandidates(STATES, undefined);
    expect(bare.some((c) => c.key.startsWith('dev:'))).toBe(false);
    expect(bare.find((c) => c.key === 'stem:dream_machine_professional')?.kind).toBe(
      'rg_router_1u',
    );
  });

  it('is deterministic whatever the order of the states', () => {
    expect(buildCandidates([...STATES].reverse(), REGISTRY)).toEqual(candidates);
  });

  it('carries names only, never a state value', () => {
    const json = JSON.stringify(candidates);
    for (const value of ['4200', '1500', '231']) expect(json).not.toContain(value);
  });
});

describe('buildCandidates: what each one is', () => {
  it.each([
    ['dev:d_udm', 'rg_router_1u', 1, 'high'],
    ['stem:usw_24_poe', 'rg_switch_24_poe', 1, 'high'],
    ['dev:d_pdu', 'rg_pdu_1u_8', 1, 'high'],
    ['stem:ups', 'rg_ups_2u', 2, 'medium'],
    ['stem:truenas', 'rg_nas_2u_8bay', 2, 'high'],
    ['stem:ubuntu_server', 'rg_server_2u', 2, 'medium'],
    ['stem:pve', 'rg_server_2u', 2, 'medium'],
    ['stem:pi_hole', 'rg_pi_tray_19', 1, 'medium'],
    ['stem:slzb_06p10', 'rg_ap_tray_1u', 1, 'high'],
    ['dev:d_labplug', 'rg_pdu_1u_8', 1, 'medium'],
  ] as const)('%s is %s (%iU, %s)', (key, kind, u, confidence) => {
    expect(by(key)).toMatchObject({ kind, u, confidence });
  });

  it('says it in one plain sentence', () => {
    expect(by('dev:d_udm').why).toBe('UniFi Dream Machine Pro, 1U router');
    expect(by('stem:usw_24_poe').why).toMatch(/^USW 24 PoE, 1U 24 port PoE switch$/);
  });

  it('carries the registry maker, model and area', () => {
    expect(by('dev:d_udm')).toMatchObject({
      name: 'UniFi Dream Machine Pro',
      manufacturer: 'Ubiquiti',
      model: 'UDM-Pro',
      area: 'Homelab',
    });
  });

  it('guesses low for a homelab-like area and for nothing else', () => {
    expect(by('dev:d_fan')).toMatchObject({
      kind: 'rg_unknown_1u',
      confidence: 'low',
      area: 'Homelab',
    });
    expect(by('dev:d_garage')).toMatchObject({
      kind: 'rg_unknown_1u',
      confidence: 'low',
      area: 'Garage',
    });
    expect(by('dev:d_garage').why).toMatch(/Garage/);
    // the same ESP32 in the bedroom, and a bare thermometer in the garage, are not rack gear
    expect(candidates.some((c) => c.key === 'dev:d_node' || c.key === 'dev:d_thermo')).toBe(false);
  });

  it('does not take a smart plug for a PDU outside a homelab-like area', () => {
    expect(candidates.some((c) => c.key === 'stem:office_plug')).toBe(false);
    expect(candidates.some((c) => c.key === 'stem:washing_machine')).toBe(false);
  });

  it('does not take a wall light switch in the garage for a network switch', () => {
    const wall = [st('switch.garage_light_switch', 'on', { friendly_name: 'Garage light switch' })];
    expect(buildCandidates(wall, undefined)).toEqual([]);
    const withPorts = [
      ...wall,
      st('binary_sensor.garage_light_switch_port_1', 'on', { device_class: 'connectivity' }),
    ];
    expect(buildCandidates(withPorts, undefined).map((c) => c.kind)).toEqual(['rg_switch_8']); // a port reading makes it a network switch
  });

  it('sorts the surest guess first', () => {
    const ranks = candidates.map((c) => ({ high: 3, medium: 2, low: 1 })[c.confidence]);
    expect(ranks).toEqual([...ranks].sort((a, b) => b - a));
  });
});

describe('buildCandidates: entities', () => {
  it('links the tracker, then the useful readings, and leaves the rest to add', () => {
    const udm = by('dev:d_udm');
    expect(udm.primary).toBe('device_tracker.dream_machine_professional');
    expect(udm.extras).toEqual([
      'sensor.dream_machine_professional_temperature',
      'sensor.dream_machine_professional_cpu_utilization',
      'sensor.dream_machine_professional_memory_utilization',
      'binary_sensor.dream_machine_professional_wan_port',
      'binary_sensor.dream_machine_professional_lan_port_1',
      'binary_sensor.dream_machine_professional_lan_port_2',
      'sensor.dream_machine_professional_wan_download',
    ]);
    expect(udm.unlinked).toEqual([]);
  });

  it('keeps a big port set out of the links but offers it', () => {
    const usw = by('stem:usw_24_poe');
    expect(usw.primary).toBe('device_tracker.usw_24_poe');
    expect(usw.extras).toEqual([
      'sensor.usw_24_poe_power',
      'sensor.usw_24_poe_temperature',
      'sensor.usw_24_poe_poe_power',
    ]);
    expect(usw.unlinked).toHaveLength(24);
    expect(usw.unlinked).toContain('switch.usw_24_poe_port_1_poe');
  });

  it('uses the status sensor of a UPS as its primary and its battery, runtime and load as extras', () => {
    const ups = by('stem:ups');
    expect(ups.primary).toBe('sensor.ups_status');
    expect(ups.extras).toEqual([
      'sensor.ups_battery_charge',
      'sensor.ups_battery_runtime',
      'sensor.ups_load',
    ]);
    expect(ups.unlinked).toEqual(['sensor.ups_input_voltage']);
  });

  it('takes the total of a PDU and no outlet as its primary', () => {
    const pdu = by('dev:d_pdu');
    expect(pdu.primary).toBeUndefined();
    expect(pdu.extras).toEqual(['sensor.usp_pdu_pro_total_power']);
    expect(pdu.unlinked).toHaveLength(4);
  });

  it('picks CPU, memory and disk for a server and a NAS', () => {
    expect(by('stem:pve').extras).toEqual([
      'sensor.pve_cpu_used',
      'sensor.pve_memory_used',
      'sensor.pve_disk_used',
    ]);
    expect(by('stem:truenas').extras).toEqual([
      'sensor.truenas_cpu_usage',
      'sensor.truenas_memory_usage',
      'sensor.truenas_pool_main_usage',
    ]);
  });

  it('never has more than 12 extras and never repeats an entity', () => {
    for (const c of candidates) {
      const all = [c.primary, ...c.extras, ...c.unlinked].filter(Boolean);
      expect(c.extras.length).toBeLessThanOrEqual(12);
      expect(new Set(all).size).toBe(all.length);
    }
  });

  it('marks a candidate whose entities the plan already links', () => {
    const linked = buildCandidates(STATES, REGISTRY, new Set(['sensor.ups_load']));
    expect(linked.find((c) => c.key === KEYS.ups)?.alreadyLinked).toBe(true);
    expect(linked.find((c) => c.key === KEYS.nas)?.alreadyLinked).toBe(false);
  });
});

describe('planImport', () => {
  const empty = { items: [] as Item[] };
  const plan = (picks: string[], order?: string[], cap = 12) =>
    planImport(empty, candidates, pick(...picks), fit(cap), order);

  it('places top down, the router first and the UPS at the bottom', () => {
    const out = plan([KEYS.ups, KEYS.nas, KEYS.switch, KEYS.router]);
    expect(out.skipped).toEqual([]);
    expect(out.placements.map((p) => [p.kind, p.u])).toEqual([
      ['rg_router_1u', 12],
      ['rg_switch_24_poe', 11],
      ['rg_nas_2u_8bay', 9],
      ['rg_ups_2u', 7],
    ]);
  });

  it('gives each placement its primary, extras and label', () => {
    const [router] = plan([KEYS.router]).placements;
    expect(router).toMatchObject({
      key: KEYS.router,
      entity: 'device_tracker.dream_machine_professional',
      label: 'UniFi Dream Machine Pro',
      size: 1,
      width: '19',
    });
    expect(router.entities).toEqual(by(KEYS.router).extras);
  });

  it('honours the order it is given', () => {
    const out = plan([KEYS.router, KEYS.ups], [KEYS.ups, KEYS.router]);
    expect(out.placements.map((p) => [p.key, p.u])).toEqual([
      [KEYS.ups, 11],
      [KEYS.router, 10],
    ]);
  });

  it('skips what does not fit, with a plain reason', () => {
    const out = plan([KEYS.router, KEYS.switch], undefined, 1);
    expect(out.placements.map((p) => p.key)).toEqual([KEYS.router]);
    expect(out.skipped).toEqual([
      { key: KEYS.switch, why: expect.stringMatching(/no free space/i) },
    ]);
  });

  it('skips an unknown key and a candidate picked twice', () => {
    const out = plan([KEYS.router, 'dev:gone', KEYS.router]);
    expect(out.placements).toHaveLength(1);
    expect(out.skipped.map((s) => s.key)).toEqual([KEYS.router, 'dev:gone']);
  });

  it('adds nothing on a second run once the plan links what the first one placed', () => {
    const first = plan([KEYS.router, KEYS.switch, KEYS.ups]);
    const items: Item[] = first.placements.map((p, i) => ({
      id: `g${i}`,
      kind: p.kind,
      x: 0,
      y: 0,
      rot: 0,
      w: 0.4,
      d: 0.4,
      h: 0.04,
      mount: { rack: 'r1', u: p.u },
      ...(p.entity ? { entity: p.entity } : {}),
      entities: p.entities,
    }));
    const again = buildCandidates(STATES, REGISTRY, linkedEntityIds({ items }));
    expect(
      again
        .filter((c) => c.alreadyLinked)
        .map((c) => c.key)
        .sort(),
    ).toEqual([KEYS.router, KEYS.switch, KEYS.ups].sort());
    const second = planImport(
      { items },
      again,
      pick(KEYS.router, KEYS.switch, KEYS.ups, KEYS.nas),
      fit(12),
    );
    expect(second.placements.map((p) => p.key)).toEqual([KEYS.nas]);
    expect(second.skipped.map((s) => s.key).sort()).toEqual(
      [KEYS.router, KEYS.switch, KEYS.ups].sort(),
    );
    // a stale candidate list (scanned before the first run) is caught by the plan itself
    const stale = planImport({ items }, candidates, pick(KEYS.router), fit(12));
    expect(stale.placements).toEqual([]);
    expect(stale.skipped[0].why).toMatch(/already linked/i);
  });

  it('never gives one entity to two pieces in the same run', () => {
    const twin: ImportCandidate = { ...by(KEYS.ups), key: 'stem:ups_copy', alreadyLinked: false };
    const out = planImport(empty, [...candidates, twin], pick(KEYS.ups, twin.key), fit(12));
    expect(out.placements).toHaveLength(1);
    expect(out.skipped[0].key).toBe('stem:ups_copy');
  });

  it('keeps only the entities the candidate offered and bounds the label', () => {
    const out = planImport(
      empty,
      candidates,
      [
        {
          key: KEYS.switch,
          primary: 'sensor.not_offered',
          entities: ['sensor.usw_24_poe_power', 'sensor.not_offered', 'sensor.usw_24_poe_power'],
          name: `  ${'x'.repeat(80)}  `,
        },
      ],
      fit(12),
    );
    const [p] = out.placements;
    expect(p.entity).toBe('device_tracker.usw_24_poe');
    expect(p.entities).toEqual(['sensor.usw_24_poe_power']);
    expect(p.label).toHaveLength(40);
  });

  it('lets the owner change the kind and its size, and carries a rear piece through', () => {
    const rear: ImportCandidate = {
      ...by(KEYS.nas),
      primary: undefined,
      extras: [],
      unlinked: [],
      key: 'stem:vpdu',
      kind: 'rg_pdu_0u_12',
      u: 0,
      face: 'rear',
    };
    const seen: number[] = [];
    const spy: FirstFree = (size, width, placed) => {
      seen.push(size);
      return fit(12)(size, width, placed);
    };
    const out = planImport(
      empty,
      [...candidates, rear],
      [{ key: 'stem:vpdu' }, { key: KEYS.nas, kind: 'rg_nas_4u_24bay', u: 4 }],
      spy,
    );
    expect(seen).toEqual([4, 0]);
    expect(out.placements.find((p) => p.key === 'stem:vpdu')).toMatchObject({
      u: 0,
      face: 'rear',
      size: 0,
    });
    expect(out.placements.find((p) => p.key === KEYS.nas)).toMatchObject({
      kind: 'rg_nas_4u_24bay',
      u: 9,
      size: 4,
    });
  });

  it('is deterministic', () => {
    const picks = [KEYS.ups, KEYS.router, KEYS.nas, KEYS.switch];
    expect(plan(picks)).toEqual(plan(picks));
  });
});
