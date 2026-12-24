// The owner's 6U wall rack and the wizard: what is proposed, what does not fit and why, the half width offer that makes it fit, the guests nobody could place, and the services
// reaching the plan.
import { describe, expect, it } from 'vitest';
import type { Plan } from '@/features/plans/domain/plan.model';
import { halfWidthOffer } from '@/features/racks/domain/rack-import-fit.utils';
import { withAssigned } from '@/features/racks/domain/rack-import-loose.utils';
import { applyImport, previewImport } from '@/features/racks/domain/rack-import-preview.utils';
import { refreshMounted } from '@/features/racks/domain/rack-import-refresh.utils';
import { defaultPicks, placeOrder } from '@/features/racks/domain/rack-import-view.utils';
import { linkedEntityIds, scanImport } from '@/features/racks/domain/rack-import.utils';
import { syncMounts } from '@/features/racks/domain/rack-layout.utils';
import { mountedIn } from '@/features/racks/domain/rack-ops.utils';
import { cleanServices } from '@/features/racks/domain/rack-sanitize.utils';
import { emptyPlan, gearItem, rackItem } from './rack-core.fixture';
import { HOMELAB_REGISTRY, HOMELAB_STATES } from './rack-import-homelab.fixture';

const wall = (): Plan => syncMounts(emptyPlan([rackItem('r', 'rk_wall_6u_450', 2, 3)]));
const scan = scanImport(HOMELAB_STATES, HOMELAB_REGISTRY);
const picks = defaultPicks(scan.candidates);
const order = placeOrder(scan.candidates, picks, 'top', []);
const preview = previewImport(wall(), 'r', scan.candidates, picks, order);

describe('the owner 6U wall rack', () => {
  it('proposed as guessed, the five pieces need 7U: Thor is left out and the sentence says so', () => {
    expect(preview.skipped.map((s) => s.name)).toEqual(['Thor']);
    expect(preview.hint).toContain('need 7U');
    expect(preview.hint).toContain('this rack has 6U free');
  });

  it('offers to mount the mini PC and the coordinator half width, and then everything fits in 5U of 6', () => {
    const offer = halfWidthOffer(wall(), 'r', scan.candidates, picks, preview, 'top', []);
    expect(offer?.names.sort()).toEqual(['Thor', 'Zigbee coordinator']);
    expect(offer?.left).toBe(0);
    const next = { ...picks, ...offer?.changed };
    const done = previewImport(
      wall(),
      'r',
      scan.candidates,
      next,
      placeOrder(scan.candidates, next, 'top', []),
    );
    expect(done.skipped).toEqual([]);
    const at = Object.fromEntries(done.lines.map((l) => [l.name, l.range]));
    expect(at['Dream Machine Pro']).toBe('U6');
    expect(at['USW-24-PoE']).toBe('U5');
    expect(at.Thor).toBe(at['Zigbee coordinator']);
    expect(at['Smart-UPS 1500']).toBe('U1 to 2');
    const slots = done.lines.filter((l) => l.width === 'half').map((l) => l.slot);
    expect(slots.sort()).toEqual([0, 1]);
  });

  it('mounts Thor with its four services, and the services are in the plan (valid, within the bounds)', () => {
    const offer = halfWidthOffer(wall(), 'r', scan.candidates, picks, preview, 'top', []);
    const next = { ...picks, ...offer?.changed };
    const done = previewImport(
      wall(),
      'r',
      scan.candidates,
      next,
      placeOrder(scan.candidates, next, 'top', []),
    );
    const out = applyImport(wall(), 'r', done.lines);
    expect(out.left).toBe(0);
    const thor = mountedIn(out.plan, 'r').find((i) => i.gear?.label === 'Thor');
    expect(thor?.services?.map((s) => s.label)).toEqual([
      'ha.thor.housey.ro',
      'docker',
      'njord.housey.ro',
      'zoraxy',
    ]);
    expect(cleanServices(thor?.services)).toEqual(thor?.services);
  });

  it('odin and Nasty are unticked, listed with their services, and ticking Nasty mounts it with its apps', () => {
    const nasty = scan.candidates.find((c) => c.name === 'Nasty');
    const on = { ...picks, [nasty?.key ?? '']: { on: true, extras: [] } };
    const big = syncMounts(emptyPlan([rackItem('r', 'rk_cab_42u_800x1000', 2, 3)]));
    const pv = previewImport(
      big,
      'r',
      scan.candidates,
      on,
      placeOrder(scan.candidates, on, 'top', []),
    );
    const out = applyImport(big, 'r', pv.lines);
    const placed = mountedIn(out.plan, 'r').find((i) => i.gear?.label === 'Nasty');
    expect(placed?.services).toHaveLength(19);
    expect(placed?.entity).toBe('binary_sensor.nasty_status');
  });
});

describe('guests no host could be proven for', () => {
  it('wait for the owner: assigned to a machine they become its services, left out they are not added', () => {
    const noVia = {
      ...HOMELAB_REGISTRY,
      devices: HOMELAB_REGISTRY.devices.map(({ viaDeviceId: _v, ...d }) => d),
    };
    const s = scanImport(HOMELAB_STATES, noVia);
    expect(s.candidates.every((c) => c.kind === 'rg_nas_2u_8bay' || !c.services)).toBe(true);
    expect(s.loose.map((l) => l.service.label).sort()).toContain('zoraxy');
    const thor = s.candidates.find((c) => c.name === 'Thor');
    const zoraxy = s.loose.find((l) => l.service.label === 'zoraxy');
    const picked = withAssigned(s.candidates, s.loose, { [zoraxy?.key ?? '']: thor?.key });
    expect(picked.find((c) => c.name === 'Thor')?.services?.map((x) => x.label)).toEqual([
      'zoraxy',
    ]);
    expect(
      withAssigned(s.candidates, s.loose, {}).find((c) => c.name === 'Thor')?.services,
    ).toBeUndefined();
  });
});

describe('a piece already in a rack', () => {
  it('takes the services of the scan it does not have yet, and keeps the ones it has (the owner note too)', () => {
    const thor = scan.candidates.find((c) => c.name === 'Thor');
    const plan = syncMounts(
      emptyPlan([
        rackItem('r', 'rk_wall_6u_450', 2, 3),
        gearItem(
          't',
          'rg_server_2u',
          { rack: 'r', u: 3 },
          {
            entity: thor?.primary,
            gear: { label: 'Thor' },
            services: [{ label: 'Zoraxy', kind: 'container', note: 'reverse proxy' }],
          },
        ),
      ]),
    );
    const out = refreshMounted(plan, scan.candidates);
    const got = out.plan.items.find((i) => i.id === 't')?.services;
    expect(got?.map((s) => s.label)).toEqual([
      'Zoraxy',
      'ha.thor.housey.ro',
      'docker',
      'njord.housey.ro',
    ]);
    expect(got?.[0]).toMatchObject({
      note: 'reverse proxy',
      entity: 'binary_sensor.zoraxy_status',
    });
    expect(refreshMounted(out.plan, scan.candidates).changed).toEqual([]);
  });
});

describe('the owner plan: a 6U rack that already holds the gateway, the switch and the coordinator', () => {
  const built = syncMounts(
    emptyPlan([
      rackItem('r', 'rk_wall_6u_450', 2, 3),
      gearItem(
        'a',
        'rg_router_1u',
        { rack: 'r', u: 6 },
        { entity: 'device_tracker.dream_machine_professional' },
      ),
      gearItem(
        'b',
        'rg_switch_24_poe',
        { rack: 'r', u: 5 },
        { entity: 'device_tracker.usw_24_poe' },
      ),
      gearItem('c', 'rg_ap_tray_1u', { rack: 'r', u: 4 }, { entity: 'device_tracker.slzb_06p10' }),
    ]),
  );
  const found = scanImport(HOMELAB_STATES, HOMELAB_REGISTRY, linkedEntityIds(built));
  const on = defaultPicks(found.candidates);
  const now = previewImport(
    built,
    'r',
    found.candidates,
    on,
    placeOrder(found.candidates, on, 'top', []),
  );

  it('proposes only Thor and the UPS, and 4U do not fit in the 3U that are free', () => {
    expect(now.lines.map((l) => l.name)).toEqual(['Smart-UPS 1500']);
    expect(now.skipped.map((s) => s.name)).toEqual(['Thor']);
    expect(now.hint).toContain('this rack has 3U free');
  });

  it('offers Thor as a half width mini PC, which then fits beside the UPS', () => {
    const offer = halfWidthOffer(built, 'r', found.candidates, on, now, 'top', []);
    expect(offer).toMatchObject({ names: ['Thor'], left: 0 });
  });
});
