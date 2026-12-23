import { describe, expect, it } from 'vitest';
import { syncMounts } from '@/features/racks/domain/rack-layout.utils';
import { addLink, networkItems, netRole } from '@/features/utilities-layers/domain/network.utils';
import { emptyPlan, gearItem, rackItem } from './rack-core.fixture';

// The network layer lists network gear by catalog kind (src/features/utilities-layers/domain/network.utils.ts `ROLES`). Rack kinds and the equipment mounted in them are not in
// that table, so a mounted switch is never a floor piece of the layer, and the floor Network switch (`ut_net_switch`) keeps working.
const plan = syncMounts(
  emptyPlan([
    rackItem('r', 'rk_cab_42u_800x1000', 2, 3),
    gearItem('sw', 'rg_switch_24', { rack: 'r', u: 40 }),
    gearItem('rt', 'rg_router_1u', { rack: 'r', u: 42 }),
    { id: 'floor', kind: 'ut_net_switch', x: 5, y: 5, rot: 0, w: 0.28, d: 0.16, h: 0.05 },
    { id: 'wifi', kind: 'ut_wifi_ap', x: 6, y: 6, rot: 0, w: 0.2, d: 0.2, h: 0.04 },
  ]),
);

describe('the network layer next to racks', () => {
  it('lists the floor switch and the access point, not racks or mounted equipment', () => {
    expect(networkItems(plan).map((i) => i.id)).toEqual(['floor', 'wifi']);
    expect(netRole('rk_cab_42u_800x1000')).toBeUndefined();
    expect(netRole('rg_switch_24')).toBeUndefined();
    expect(netRole('ut_net_switch')?.kind).toBe('switch');
  });

  it('cables the floor pieces and refuses a mounted switch', () => {
    const cabled = addLink(plan, { a: 'floor', b: 'wifi' });
    expect(cabled.infra?.network?.links).toHaveLength(1);
    expect(addLink(plan, { a: 'floor', b: 'sw' })).toBe(plan);
  });
});
