// Racks: true 19 inch (and 10 inch) geometry in rack units. Floor cabinets, open frames, wall enclosures, mini racks.
// Ids `rk_*` never change. Equipment lives in catalog-rack-gear.utils.ts (`rg_*`) and is mounted by U (src/features/racks, docs/rack-manager.md).
// A size in an id is millimetres: cabinets 600x1000 = width x depth; open frames and wall enclosures name their depth only.
import type { Def } from './catalog.utils';
import { rackDef, type RackRow } from './catalog-racks-kit.utils';

const WORDS =
  'server rack cabinet 19 inch homelab network rack enclosure patch cabinet data cabinet';
const CAB_DOORS: RackRow['doors'] = { front: 'mesh', rear: 'mesh', sides: true, hinge: 'left' };
const WALL_DOORS: RackRow['doors'] = { front: 'glass', sides: true, swing: true, hinge: 'left' };

/** Plinth and top by capacity: a tall cabinet stands on a taller plinth with casters. */
const cabFrame = (u: number) =>
  u >= 42
    ? { base: 0.1, top: 0.05 }
    : u >= 24
      ? { base: 0.08, top: 0.05 }
      : { base: 0.06, top: 0.05 };
/** Load rating by capacity (kg), rough values of common cabinets. */
const cabKg = (u: number) => (u >= 42 ? 800 : u >= 27 ? 600 : u >= 24 ? 500 : 300);

const cabinet = (u: number, wMm: number, dMm: number): [string, RackRow] => [
  `rk_cab_${u}u_${wMm}x${dMm}`,
  {
    label: `Server cabinet ${u}U ${wMm} x ${dMm}`,
    tags: `${WORDS} ${u}U floor standing doors perforated ${wMm} ${dMm}`,
    frame: 'cabinet',
    u,
    w: wMm / 1000,
    d: dMm / 1000,
    ...cabFrame(u),
    maxKg: cabKg(u),
    doors: CAB_DOORS,
  },
];

const open4 = (u: number, dMm: number): [string, RackRow] => [
  `rk_open4_${u}u_${dMm}`,
  {
    label: `Open frame rack ${u}U, 4 post, ${dMm} deep`,
    tags: `${WORDS} ${u}U open frame four post 4 post open rack ${dMm}`,
    frame: 'open4',
    u,
    w: 0.55,
    d: dMm / 1000,
    base: 0.05,
    top: 0.03,
    maxKg: u >= 42 ? 450 : u >= 24 ? 300 : 150,
  },
];

const open2 = (u: number): [string, RackRow] => [
  `rk_open2_${u}u`,
  {
    label: `Open frame rack ${u}U, 2 post`,
    tags: `${WORDS} ${u}U open frame two post 2 post relay rack telco`,
    frame: 'open2',
    u,
    w: 0.55,
    d: 0.6,
    base: 0.03,
    top: 0.03,
    maxKg: u >= 42 ? 250 : 150,
  },
];

const wall = (u: number, dMm: number): [string, RackRow] => [
  `rk_wall_${u}u_${dMm}`,
  {
    label: `Wall rack ${u}U, ${dMm} deep, swing out`,
    tags: `${WORDS} ${u}U wall mount wall rack swing out glass door patch cabinet ${dMm}`,
    frame: 'wall',
    u,
    w: 0.6,
    d: dMm / 1000,
    base: 0.04,
    top: 0.04,
    maxKg: u >= 12 ? 80 : 60,
    doors: WALL_DOORS,
  },
];

const mini = (u: number): [string, RackRow] => [
  `rk_mini_${u}u`,
  {
    label: `Mini rack 10 inch ${u}U`,
    tags: `${WORDS} ${u}U mini rack 10 inch desktop 10in lab`,
    frame: 'mini',
    u,
    w: 0.32,
    d: 0.35,
    base: 0.03,
    top: 0.03,
    maxKg: u >= 9 ? 30 : 25,
  },
];

const ROWS = Object.fromEntries([
  cabinet(42, 600, 1000),
  cabinet(42, 800, 1000),
  cabinet(42, 600, 800),
  cabinet(42, 800, 800),
  cabinet(27, 600, 1000),
  cabinet(27, 600, 800),
  cabinet(24, 600, 800),
  cabinet(24, 600, 600),
  cabinet(12, 600, 800),
  cabinet(12, 600, 600),
  open4(42, 800),
  open4(24, 800),
  open4(12, 800),
  open2(42),
  open2(24),
  open2(12),
  wall(6, 450),
  wall(9, 450),
  wall(12, 450),
  wall(12, 600),
  mini(6),
  mini(9),
]);

export const RACKS: Record<string, Def> = Object.fromEntries(
  Object.entries(ROWS).map(([id, row]) => [id, rackDef(row)]),
);
