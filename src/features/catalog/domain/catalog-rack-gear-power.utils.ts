// Rack equipment, power and cooling: UPS, horizontal and vertical (0U) PDUs, a fan panel. Ids `rg_*` never change. Maker names are only search words (tags).
// `watts` is what the box itself draws (a UPS and a metered PDU lose a little), not what it carries; the rating is written in the tags. `wh` = battery energy for the runtime estimate.
import type { Def } from './catalog.utils';
import { b, BLACK_METAL } from './parts-kit.utils';
import {
  DARK,
  gearDef,
  label,
  on,
  vent,
  type Ctx,
  type GearRow,
} from './catalog-rack-gear-kit.utils';
import type { GearSpec } from '@/features/racks/domain/rack.model';

const POWER = 'power rack mount 19 inch homelab';
const BUTTON = '#b8bcc2';
const SOCKET = '#1b1c1f';

const upsRow = (
  u: number,
  dMm: number,
  wh: number,
  watts: number,
  kg: number,
  va: string,
): GearRow => ({
  label: `UPS ${u}U rack mount, ${va}`,
  tags: `${POWER} UPS uninterruptible power supply battery backup APC Smart-UPS CyberPower Eaton ${va} ${u}U line interactive`,
  gear: { role: 'ups', u, width: '19', watts, wh, kg },
  d: dMm / 1000,
  face: '#484c53',
  parts: (c) => [
    on(c, -0.13, 0, 0.06, 0.03, '#0e2a1e', { detail: 1, rough: 0.08 }, 0.0014),
    on(c, -0.13, 0, 0.04, 0.004, '#6fd39a', { detail: 2 }, 0.0018),
    ...[-0.06, -0.045, -0.03].map((x) =>
      on(c, x, -0.005, 0.008, 0.008, BUTTON, { detail: 2 }, 0.002),
    ),
    ...vent(c, 0.03, 0, 0.1, c.h - 0.03, 8),
    ...[-1, 1].map((s) =>
      on(c, s * (c.w / 2 - 0.014), 0, 0.012, 0.04, '#5b5f67', { detail: 2 }, 0.004),
    ),
    label(c, -0.2, 0.02, 0.03),
  ],
});

/** Outlets of a horizontal PDU: a dark socket plate (trims) with its slot (small details). */
const outlets = (c: Ctx, n: number) => {
  const pitch = c.w > 0.4 ? 0.045 : 0.03;
  return Array.from({ length: n }, (_, i) => {
    const x = -c.w / 2 + 0.075 + i * pitch;
    return [
      on(c, x, 0, pitch - 0.013, 0.03, SOCKET, { detail: 1 }, 0.0012),
      on(c, x, 0, pitch - 0.024, 0.01, '#000000', { detail: 2 }, 0.0018),
    ];
  }).flat();
};

const pduRow = (n: number, width: GearSpec['width'], rating: string): GearRow => ({
  label: `${width === '10' ? '10 inch ' : ''}PDU 1U, ${n} outlets`,
  tags: `${POWER} PDU power distribution unit power strip outlets ${n} ${rating} APC Eaton CyberPower ${width === '10' ? 'mini' : 'horizontal'}`,
  gear: { role: 'pdu', u: 1, width, ports: n, watts: 3, kg: width === '10' ? 0.8 : 1.6 },
  d: width === '10' ? 0.06 : 0.08,
  face: '#50545c',
  parts: (c) => [
    ...outlets(c, n),
    ...(width === '19'
      ? [on(c, c.w / 2 - 0.03, 0, 0.012, 0.02, '#c8552b', { detail: 2 }, 0.002)]
      : []),
  ],
});

/** Vertical PDU: a slim bar at the rear of the rack, outlets evenly down its length, the cord leaves at the bottom. */
const verticalRow = (n: number, len: number, rating: string): GearRow => ({
  label: `Vertical PDU 0U, ${n} outlets`,
  tags: `${POWER} PDU vertical 0U zero U power distribution unit power strip outlets ${n} ${rating} APC Eaton CyberPower rear`,
  gear: { role: 'pdu', u: 0, width: '19', ports: n, watts: 4, kg: len * 3 },
  d: 0.05,
  len,
  shell: 'none',
  parts: (c) => {
    const pitch = (len - 0.3) / (n - 1);
    return [
      b(0, len / 2, 0, 0.045, len, 0.045, '#1f2023', BLACK_METAL),
      b(0, 0.03, 0, 0.05, 0.06, 0.05, '#101113', { detail: 1 }),
      ...Array.from({ length: n }, (_, i) => {
        const y = 0.12 + i * pitch - len / 2;
        return [
          on(c, 0, y, 0.034, 0.03, '#34373c', { detail: 1 }, 0.0012),
          on(c, 0, y, 0.02, 0.012, '#000000', { detail: 2 }, 0.0018),
        ];
      }).flat(),
    ];
  },
});

/** Fan panel: four grilles with a cross of blades each; the blades spin about the z axis while the linked entity is on. */
const fans = (c: Ctx) =>
  [-0.15, -0.05, 0.05, 0.15].flatMap((x) => [
    on(c, x, 0, 0.038, 0.038, DARK, { detail: 1 }, 0.0012),
    on(c, x, 0, 0.034, 0.005, '#4a4d54', { detail: 1, spin: { axis: 'z', rpm: 900 } }, 0.0022),
    on(c, x, 0, 0.005, 0.034, '#4a4d54', { detail: 1, spin: { axis: 'z', rpm: 900 } }, 0.0026),
    on(c, x, 0, 0.008, 0.008, '#101113', { detail: 2 }, 0.003),
  ]);

const ROWS: Record<string, GearRow> = {
  rg_ups_2u: upsRow(2, 430, 288, 25, 24, '1500 VA'),
  rg_ups_3u: upsRow(3, 600, 576, 40, 45, '3000 VA'),
  rg_pdu_1u_8: pduRow(8, '19', '16A 3680W'),
  rg_pdu_0u_12: verticalRow(12, 1.0, '16A 3680W'),
  rg_pdu_0u_24: verticalRow(24, 1.4, '32A 7360W'),
  rg_pdu_10_6: pduRow(6, '10', '10A 2300W'),
  rg_fan_1u: {
    label: 'Fan panel 1U, 4 fans',
    tags: `${POWER} fan panel cooling ventilation airflow exhaust 4 fans thermal`,
    gear: { role: 'fan', u: 1, width: '19', watts: 20, kg: 2 },
    d: 0.08,
    face: '#50545c',
    parts: (c) => fans(c),
  },
};

export const GEAR_POWER: Record<string, Def> = Object.fromEntries(
  Object.entries(ROWS).map(([id, row]) => [id, gearDef(row)]),
);
