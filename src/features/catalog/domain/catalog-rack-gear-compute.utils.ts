// Rack equipment, compute: servers, NAS, Raspberry Pi trays, mini PCs and the unknown box. Ids `rg_*` never change. Maker names are only search words (tags).
// Draw (`watts`, `kg`) are rough typical numbers; the Rack Manager shows them as declared, never measured.
import type { Def } from './catalog.utils';
import { b } from './parts-kit.utils';
import {
  bays,
  gearDef,
  label,
  on,
  tray,
  vent,
  type Ctx,
  type GearRow,
} from './catalog-rack-gear-kit.utils';
import { piSlots } from '@/features/racks/domain/rack-leds.utils';
import type { GearSpec } from '@/features/racks/domain/rack.model';

const SERVER_WORDS = 'rack server 19 inch homelab compute Dell PowerEdge HP ProLiant Supermicro';
const NAS_WORDS = 'NAS storage drives disks Synology QNAP TrueNAS rack mount network storage';
const PI_WORDS = 'Raspberry Pi cluster tray kubernetes k3s pi rack mount boards';
const BUTTON = '#b8bcc2';

/** Controls on the right of a server or NAS plate: the power button and a service label. */
const controls = (c: Ctx) => [
  on(c, c.w / 2 - 0.026, -0.011, 0.007, 0.007, BUTTON, { detail: 2 }, 0.002),
  label(c, c.w / 2 - 0.03, 0.012, 0.025),
];

const server = (
  id: string,
  u: number,
  dMm: number,
  drives: number,
  watts: number,
  kg: number,
  name: string,
): [string, GearRow] => [
  id,
  {
    label: `${name} rack server ${u}U, ${dMm} mm deep`,
    tags: `${SERVER_WORDS} ${u}U ${dMm}`,
    gear: { role: 'server', u, width: '19', watts, drives, kg },
    d: dMm / 1000,
    face: '#50545c',
    parts: (c) => [...bays(c, drives), ...controls(c)],
  },
];

const nas = (
  id: string,
  u: number,
  drives: number,
  watts: number,
  kg: number,
): [string, GearRow] => [
  id,
  {
    label: `NAS ${u}U, ${drives} bay`,
    tags: `${NAS_WORDS} ${u}U ${drives} bay`,
    gear: { role: 'nas', u, width: '19', watts, drives, kg },
    d: u >= 4 ? 0.65 : 0.55,
    face: '#4d5159',
    parts: (c) => [...bays(c, drives), ...controls(c)],
  },
];

/** Raspberry Pi boards standing on edge, port side to the front: a dark slot, the Ethernet jack and two USB stacks each. */
const pis = (c: Ctx, n: number) =>
  piSlots(n, c.w).xs.flatMap((x) => [
    on(c, x, 0, piSlots(n, c.w).sw - 0.004, c.h - 0.008, '#0b0b0c', { detail: 1 }, 0.0012),
    on(c, x - 0.0165, -0.004, 0.0155, 0.0135, '#9a9ea6', { detail: 2 }, 0.0016),
    on(c, x + 0.003, -0.004, 0.0135, 0.0135, '#4a6fa5', { detail: 2 }, 0.0016),
    on(c, x + 0.0185, -0.004, 0.0135, 0.0135, '#4a6fa5', { detail: 2 }, 0.0016),
  ]);

const piTray = (
  id: string,
  name: string,
  width: GearSpec['width'],
  n: number,
  dMm: number,
): [string, GearRow] => [
  id,
  {
    label: `Raspberry Pi tray ${name}, ${n} boards`,
    tags: `${PI_WORDS} ${name} ${n} pi 4 pi 5 zero`,
    gear: { role: 'pi', u: 1, width, ports: n, watts: n * 5, kg: 1 + n * 0.1 },
    d: dMm / 1000,
    parts: (c) => pis(c, n),
  },
];

const ROWS: Record<string, GearRow> = Object.fromEntries([
  server('rg_server_1u_short', 1, 450, 4, 90, 8, 'Short'),
  server('rg_server_1u', 1, 650, 8, 150, 14, 'Deep'),
  server('rg_server_2u_short', 2, 450, 8, 180, 15, 'Short'),
  server('rg_server_2u', 2, 650, 12, 250, 22, 'Deep'),
  server('rg_server_3u', 3, 650, 12, 350, 28, 'Deep'),
  server('rg_server_4u', 4, 650, 24, 450, 35, 'Deep'),
  nas('rg_nas_2u_8bay', 2, 8, 90, 14),
  nas('rg_nas_2u_12bay', 2, 12, 120, 20),
  nas('rg_nas_4u_24bay', 4, 24, 220, 38),
  piTray('rg_pi_tray_19', '19 inch', '19', 4, 200),
  piTray('rg_pi_tray_10_2', '10 inch', '10', 2, 150),
  piTray('rg_pi_tray_10_4', '10 inch', '10', 4, 150),
  piTray('rg_pi_tray_half', 'half width', 'half', 2, 150),
]);

ROWS.rg_minipc_half_1u = {
  label: 'Mini PC half width 1U',
  tags: 'mini PC half width NUC mini server rack mount homelab 1U compact Intel N100 Beelink',
  gear: { role: 'server', u: 1, width: 'half', watts: 15, kg: 1.5 },
  d: 0.2,
  face: '#50545c',
  parts: (c) => [
    ...vent(c, -0.045, 0, 0.09, 0.028, 6),
    on(c, 0.02, -0.006, 0.012, 0.005, '#050506', { detail: 2 }, 0.0014),
    on(c, 0.04, -0.006, 0.012, 0.005, '#050506', { detail: 2 }, 0.0014),
    on(c, c.w / 2 - 0.026, -0.011, 0.007, 0.007, BUTTON, { detail: 2 }, 0.002),
  ],
};

ROWS.rg_minipc_shelf_10 = {
  label: 'Mini PC shelf 10 inch 1U',
  tags: 'mini PC NUC shelf 10 inch 1U tray Intel NUC Beelink Minisforum Lenovo Tiny rack mount homelab',
  gear: { role: 'shelf', u: 1, width: '10', watts: 15, kg: 2 },
  d: 0.25,
  shell: 'plate',
  parts: (c) => [
    ...tray(c),
    b(0, 0.0215, -0.0165, 0.117, 0.037, 0.112, '#2d2f33', { tex: 'plastic', rough: 0.5 }),
    b(0, 0.0399, -0.0165, 0.113, 0.0008, 0.108, '#7e828a', {
      tex: 'metal',
      metal: 0.8,
      rough: 0.4,
      detail: 1,
    }),
    on(c, 0.02, 0.0, 0.012, 0.005, '#050506', { detail: 2 }, 0.0014),
    label(c, -0.05, 0, 0.025),
  ],
};

ROWS.rg_unknown_1u = {
  label: 'Unknown device 1U',
  tags: 'unknown generic box device 1U rack mount other equipment placeholder black box',
  gear: { role: 'unknown', u: 1, width: '19', watts: 30, kg: 5 },
  d: 0.4,
  face: '#3d4046',
  parts: (c) => [...vent(c, 0.05, 0, 0.2, 0.028, 8), label(c, -0.12, 0, 0.06)],
};

export const GEAR_COMPUTE: Record<string, Def> = Object.fromEntries(
  Object.entries(ROWS).map(([id, row]) => [id, gearDef(row)]),
);
