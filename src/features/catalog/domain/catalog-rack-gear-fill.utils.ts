// Rack equipment, filler: cable manager, blanking panels, shelves. Cheap on purpose (a few parts each): a 42U rack may hold dozens of them. Ids `rg_*` never change.
import type { Def } from './catalog.utils';
import { U_M } from '@/features/racks/domain/rack.model';
import { DARK, gearDef, on, tray, type GearRow } from './catalog-rack-gear-kit.utils';

const FILL = 'rack mount 19 inch homelab';
const RING = '#5b5f67';

/** Mounting holes of a plate: a pair at the centre of every U. */
const screws = (u: number, w: number) =>
  Array.from({ length: u }, (_, k) => (k - (u - 1) / 2) * U_M).flatMap((y) =>
    [-1, 1].map((s) => ({ x: s * (w / 2 - 0.006), y })),
  );

const blank = (u: number): GearRow => ({
  label: `Blanking panel ${u}U`,
  tags: `${FILL} blanking panel blank filler cover plate air flow ${u}U`,
  gear: { role: 'blank', u, width: '19', kg: 0.3 * u },
  d: 0.02,
  shell: 'plate',
  // the shell already draws the pair at the middle of a 1U plate
  parts: (c) =>
    (u > 1 ? screws(u, c.w) : []).map((p) =>
      on(c, p.x, p.y, 0.004, 0.004, DARK, { detail: 2 }, 0.0004),
    ),
});

const shelf = (u: number, vented: boolean): GearRow => ({
  label: `${vented ? 'Vented shelf' : 'Shelf'} ${u}U`,
  tags: `${FILL} shelf tray cantilever ${vented ? 'vented perforated airflow ' : ''}${u}U holds a loose device modem`,
  gear: { role: 'shelf', u, width: '19', kg: 2.5 },
  d: 0.4,
  shell: 'plate',
  parts: (c) => tray(c, vented),
});

const ROWS: Record<string, GearRow> = {
  rg_cable_1u: {
    label: 'Cable manager 1U, brush strip',
    tags: `${FILL} cable manager cable management brush strip D ring finger duct patch cables tidy`,
    gear: { role: 'cable', u: 1, width: '19', kg: 1 },
    d: 0.08,
    parts: (c) => [
      on(c, 0, 0, c.w - 0.1, 0.014, DARK, { detail: 1 }, 0.0012),
      on(c, 0, 0, c.w - 0.1, 0.006, '#1a1a1a', { detail: 2 }, 0.0022),
      ...[-0.2, 0.2].map((x) => on(c, x, 0, 0.012, 0.03, RING, { detail: 2 }, 0.004)),
    ],
  },
  rg_blank_1u: blank(1),
  rg_blank_2u: blank(2),
  rg_shelf_1u: shelf(1, false),
  rg_shelf_2u: shelf(2, false),
  rg_shelf_vented_1u: shelf(1, true),
};

export const GEAR_FILL: Record<string, Def> = Object.fromEntries(
  Object.entries(ROWS).map(([id, row]) => [id, gearDef(row)]),
);
