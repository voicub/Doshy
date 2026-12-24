import { describe, expect, it } from 'vitest';
import type { Item, Plan } from '@/features/plans/domain/plan.model';
import { refreshMounted } from '@/features/racks/domain/rack-import-refresh.utils';
import { buildCandidates, linkedEntityIds } from '@/features/racks/domain/rack-import.utils';
import { syncMounts } from '@/features/racks/domain/rack-layout.utils';
import { emptyPlan, gearItem, rackItem } from './rack-core.fixture';
import { UNIFI_LAB_REGISTRY, UNIFI_LAB_STATES } from './rack-import-unifi-lab.fixture';

/** What an older import left in a small wall rack: an unlabeled switch, the gateway on the copies, the coordinator on its VPN sensor, plus a room cabinet linked to the rack light. */
const old = (): Plan =>
  syncMounts(
    emptyPlan([
      rackItem('w', 'rk_wall_6u_450', 5, 0),
      gearItem('sw', 'rg_switch_24_poe', { rack: 'w', u: 6 }),
      gearItem(
        'gw',
        'rg_router_1u',
        { rack: 'w', u: 5 },
        {
          entity: 'device_tracker.dream_machine_professional',
          entities: ['sensor.dream_machine_professional_cpu_utilization_2', 'sensor.my_own'],
          gear: { label: 'Dream Machine Professional', notes: 'top of rack' },
        },
      ),
      gearItem(
        'zb',
        'rg_ap_tray_1u',
        { rack: 'w', u: 4 },
        {
          entity: 'binary_sensor.slzb_06p10_vpn',
          gear: { label: 'SLZB-06P10' },
        },
      ),
      { ...rackItem('cab', 'lv_network_cabinet', 1, 1), entity: 'light.rack_light' } as Item,
    ]),
  );
const scan = (p: Plan) => buildCandidates(UNIFI_LAB_STATES, UNIFI_LAB_REGISTRY, linkedEntityIds(p));
const byId = (p: Plan, id: string): Item => p.items.find((i) => i.id === id) as Item;

describe('refreshMounted', () => {
  const plan = old();
  const out = refreshMounted(plan, scan(plan));

  it('renames and relinks the pieces, keeping place, kind and the owner notes', () => {
    expect(byId(out.plan, 'gw')).toMatchObject({
      kind: 'rg_router_1u',
      mount: { rack: 'w', u: 5 },
      entity: 'device_tracker.dream_machine_professional',
      gear: { label: 'Dream Machine Pro', notes: 'top of rack' },
    });
    expect(byId(out.plan, 'zb')).toMatchObject({
      mount: { rack: 'w', u: 4 },
      entity: 'device_tracker.slzb_06p10',
      gear: { label: 'Zigbee coordinator' },
    });
  });

  it('takes the entities of the scan once each and keeps a link the owner added', () => {
    const gw = byId(out.plan, 'gw');
    const mine = scan(plan).find((c) => c.key === 'dev:d_udm_network');
    expect(gw.entities).toEqual([...(mine?.extras ?? []), 'sensor.my_own']);
    expect(new Set(gw.entities).size).toBe(gw.entities?.length);
  });

  it('adopts the bare switch instead of proposing a second one', () => {
    expect(byId(out.plan, 'sw')).toMatchObject({
      mount: { rack: 'w', u: 6 },
      entity: 'device_tracker.usw_24_poe',
      gear: { label: 'USW-24-PoE' },
    });
    expect(out.adopted.has('dev:d_usw')).toBe(true);
  });

  it('never touches a piece that is not mounted, and a second run changes nothing', () => {
    expect(byId(out.plan, 'cab')).toBe(byId(plan, 'cab'));
    expect(refreshMounted(out.plan, scan(out.plan)).plan).toBe(out.plan);
  });

  it('keeps a label the owner wrote', () => {
    const mine = syncMounts(
      emptyPlan([
        rackItem('w', 'rk_wall_6u_450', 5, 0),
        gearItem(
          'gw',
          'rg_router_1u',
          { rack: 'w', u: 5 },
          {
            entity: 'device_tracker.dream_machine_professional',
            gear: { label: 'Gateway' },
          },
        ),
      ]),
    );
    expect(byId(refreshMounted(mine, scan(mine)).plan, 'gw').gear?.label).toBe('Gateway');
  });
});
