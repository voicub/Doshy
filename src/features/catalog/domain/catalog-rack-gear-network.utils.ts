// Rack equipment, network: router and firewall, switches (plain and PoE, 19 inch, 10 inch and half width), patch panels, fiber and modem tray, access point and coordinator tray, KVM drawer.
// Ids `rg_*` never change. Maker names are only search words (tags). `watts` is the typical draw of the box itself, PoE power comes on top (`poe` is the budget).
import type { Def } from './catalog.utils';
import { b } from './parts-kit.utils';
import {
  gearDef,
  label,
  on,
  PALE,
  ports,
  vent,
  type Ctx,
  type GearRow,
} from './catalog-rack-gear-kit.utils';
import { portCells, PORT_H, PORT_W } from '@/features/racks/domain/rack-leds.utils';
import type { GearSpec } from '@/features/racks/domain/rack.model';

const NET = 'network rack mount 19 inch homelab';
const SILVER = '#8a8e95';
const ORANGE = '#d9822b';
const FIBER = '#3a6ea5';
/** The right edge of the port area on a 19 inch plate: SFP cages and vents live to its right. */
const PORT_RIGHT = 0.175;
const SFP_X = [0.195, 0.2115];

/** The distinct row heights of a port layout, for things that follow the rows. */
const rowsOf = (c: Ctx, n: number) => [...new Set(portCells(n, c.w, c.h).map((p) => p.y))];

/** Two SFP+ uplink cages on the right of each port row. */
const sfp = (c: Ctx, n: number) =>
  rowsOf(c, n).flatMap((y) =>
    SFP_X.map((x) => on(c, x, y, PORT_W, PORT_H, SILVER, { detail: 2 }, 0.0014)),
  );

const switchRow = (
  n: number,
  poe: number,
  u: number,
  width: GearSpec['width'],
  dMm: number,
  watts: number,
  kg: number,
): GearRow => ({
  label: `${width === '10' ? '10 inch ' : width === 'half' ? 'Half width ' : ''}${poe ? 'PoE ' : ''}switch ${n} port${u > 1 ? ` ${u}U` : ''}`,
  tags: `${NET} switch ethernet gigabit ${n} port ${poe ? 'PoE power over ethernet ' : ''}${width === '19' ? 'UniFi USW Netgear Mikrotik Cisco TP-Link' : 'mini compact'}`,
  gear: { role: 'switch', u, width, ports: n, watts, kg, ...(poe ? { poe } : {}) },
  d: dMm / 1000,
  parts: (c) => {
    const wide = width === '19';
    const ys = rowsOf(c, n);
    const last = portCells(n, c.w, c.h)
      .filter((p) => p.y === ys[0])
      .pop();
    const free = PORT_RIGHT - ((last?.x ?? 0) + PORT_W / 2 + 0.02);
    return [
      ...ports(c, n),
      ...(wide ? sfp(c, n) : []),
      ...(wide && u === 1 && free > 0.04
        ? vent(c, PORT_RIGHT - free / 2, ys[0], free, 0.028, 6)
        : []),
      ...(poe ? [on(c, -c.w / 2 + 0.02, -0.012, 0.014, 0.005, ORANGE, { detail: 2 }, 0.0008)] : []),
    ];
  },
});

const SWITCHES: [string, GearRow][] = [
  ['rg_switch_8', switchRow(8, 0, 1, '19', 200, 8, 1.8)],
  ['rg_switch_8_poe', switchRow(8, 60, 1, '19', 200, 15, 2.2)],
  ['rg_switch_16', switchRow(16, 0, 1, '19', 250, 12, 2.4)],
  ['rg_switch_16_poe', switchRow(16, 135, 1, '19', 250, 25, 3.2)],
  ['rg_switch_24', switchRow(24, 0, 1, '19', 280, 20, 3.0)],
  ['rg_switch_24_poe', switchRow(24, 250, 1, '19', 330, 30, 4.5)],
  ['rg_switch_48', switchRow(48, 0, 2, '19', 350, 40, 5.5)],
  ['rg_switch_48_poe', switchRow(48, 500, 2, '19', 400, 60, 7.5)],
  ['rg_switch_10_8', switchRow(8, 0, 1, '10', 150, 6, 0.9)],
  ['rg_switch_half_8', switchRow(8, 0, 1, 'half', 200, 6, 1.0)],
];

/** One keystone row per bank of 12 gets a paper label strip above it. */
const labels = (c: Ctx, n: number) => {
  const cells = portCells(n, c.w, c.h);
  return rowsOf(c, n).flatMap((y) => {
    const row = cells.filter((p) => p.y === y);
    return Array.from({ length: Math.ceil(row.length / 12) }, (_, k) => {
      const bank = row.slice(k * 12, k * 12 + 12);
      const [x0, x1] = [bank[0].x, bank[bank.length - 1].x];
      return on(c, (x0 + x1) / 2, y + 0.0105, x1 - x0 + PORT_W, 0.004, PALE, { detail: 2 }, 0.0006);
    });
  });
};

const patchRow = (
  n: number,
  u: number,
  width: GearSpec['width'],
  dMm: number,
  kg: number,
): GearRow => ({
  label: `${width === '10' ? '10 inch ' : ''}patch panel ${n} port${u > 1 ? ` ${u}U` : ''}`,
  tags: `${NET} patch panel keystone cat6 cat6a cabling ${n} port ${width === '10' ? 'mini' : 'structured cabling'}`,
  gear: { role: 'patch', u, width, ports: n, kg },
  d: dMm / 1000,
  face: '#4d5159',
  parts: (c) => [...ports(c, n, '#17181b', '#d4d6da'), ...labels(c, n)],
});

const ROWS: Record<string, GearRow> = {
  ...Object.fromEntries(SWITCHES),
  rg_patch_24: patchRow(24, 1, '19', 100, 1.0),
  rg_patch_48: patchRow(48, 2, '19', 100, 1.8),
  rg_patch_10_12: patchRow(12, 1, '10', 80, 0.5),
  rg_router_1u: {
    label: 'Router and firewall 1U, touch display',
    tags: `${NET} router firewall gateway Dream Machine UDM UniFi pfSense OPNsense Mikrotik UDM Pro SE WAN`,
    gear: { role: 'router', u: 1, width: '19', ports: 8, watts: 25, kg: 3.5 },
    d: 0.28,
    face: '#cfd2d6',
    parts: (c) => [
      ...ports(c, 8, '#2a2c30', '#3a3d44'),
      ...[-0.045, -0.0285].map((x) =>
        on(c, x, -0.004, PORT_W, PORT_H, SILVER, { detail: 2 }, 0.0014),
      ),
      on(c, 0.06, 0, 0.05, 0.03, '#0b1c2c', { detail: 1, rough: 0.08 }, 0.0014),
      on(c, 0.06, 0, 0.036, 0.006, '#7fb4e6', { detail: 2 }, 0.0018),
      ...vent(c, 0.15, 0, 0.06, 0.028, 5),
    ],
  },
  rg_fiber_tray_1u: {
    label: 'Fiber, ONT and modem tray 1U',
    tags: `${NET} fiber ONT modem optical network terminal patch tray LC SC splice FTTH ISP`,
    gear: { role: 'fiber', u: 1, width: '19', watts: 10, kg: 3 },
    d: 0.3,
    parts: (c) => [
      on(c, -0.12, 0, 0.12, 0.034, '#e8e9ec', { detail: 1 }, 0.003),
      on(c, -0.12, 0, 0.04, 0.006, PALE, { detail: 2 }, 0.0036),
      ...Array.from({ length: 6 }, (_, i) =>
        on(c, 0.04 + i * 0.024, 0, 0.018, 0.012, FIBER, { detail: 2 }, 0.0016),
      ),
      on(c, 0.105, -0.0155, 0.14, 0.003, '#d8c04a', { detail: 2 }, 0.0006),
    ],
  },
  rg_ap_tray_1u: {
    label: 'Access point and coordinator tray 1U',
    tags: `${NET} access point AP wifi Zigbee Z-Wave coordinator SLZB dongle antenna Thread Matter UniFi U6 hub tray`,
    gear: { role: 'ap', u: 1, width: '19', watts: 5, kg: 2 },
    d: 0.2,
    parts: (c) => [
      on(c, -0.1, 0, 0.012, 0.006, '#1c1d20', { detail: 2 }, 0.004),
      on(c, -0.1, 0, 0.005, 0.003, '#c9a53f', { detail: 2 }, 0.0045),
      ...[0.06, 0.09].map((x) => on(c, x, 0, 0.006, 0.028, '#101113', { detail: 2 }, 0.004)),
      ...vent(c, 0.16, 0, 0.06, 0.028, 5),
      label(c, -0.17, 0, 0.04),
    ],
  },
  rg_kvm_1u: {
    label: 'KVM console drawer 1U',
    tags: `${NET} KVM console drawer keyboard monitor foldable screen LCD rack mount switch crash cart`,
    gear: { role: 'kvm', u: 1, width: '19', watts: 25, kg: 12 },
    d: 0.5,
    face: '#555a62',
    parts: (c) => [
      b(0, c.h - 0.0015, -0.025, c.w - 0.05, 0.002, 0.45, '#383b40', { detail: 1, bevel: 0 }),
      on(c, 0, 0, 0.14, 0.01, '#b8bcc2', { detail: 1 }, 0.0045),
      on(c, 0, 0.0165, c.w - 0.06, 0.0012, '#0e0f11', { detail: 1 }, 0.0006),
      ...[-0.2, 0.2].map((x) => on(c, x, 0, 0.01, 0.01, '#5b5f67', { detail: 2 }, 0.002)),
      label(c, -0.12, 0, 0.04),
    ],
  },
};

export const GEAR_NETWORK: Record<string, Def> = Object.fromEntries(
  Object.entries(ROWS).map(([id, row]) => [id, gearDef(row)]),
);
