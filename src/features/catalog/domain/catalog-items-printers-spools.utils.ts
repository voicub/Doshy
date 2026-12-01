// Filament spools: one standing on its edge, and stacks of three lying flat, in the usual PLA colours.
import type { Def, Part } from './catalog.utils';
import { b, cy, PLASTIC, type Opt } from './parts-kit.utils';
import { mkPrinter } from './catalog-items-printers-kit.utils';

export const SPOOL_D = 0.2; // a 1 kg spool: 200 mm flanges, 66 mm wide
export const SPOOL_W = 0.066;
const FLANGE = '#26282b';
const FLANGE_LIGHT = '#dfe0e2'; // a black filament would vanish on a black flange
const HOLE = '#101113';
const RING = 0.0015;

type Axis = 'x' | 'y' | 'z';
type SpoolOpt = { axis?: Axis; spin?: boolean; flange?: string };

const mix = (c: string, k: number) => {
  const n = parseInt(c.slice(1), 16);
  const f = (s: number) =>
    Math.round(Math.min(255, Math.max(0, ((n >> s) & 255) * k)))
      .toString(16)
      .padStart(2, '0');
  return `#${f(16)}${f(8)}${f(0)}`;
};

/** One spool centred on (x, y, z) whose axle runs along `axis` (z = facing the front, x = side on, y = lying flat). With `spin` the spokes turn while the printer runs. */
export function spool(x: number, y: number, z: number, c: string, o: SpoolOpt = {}): Part[] {
  const { axis = 'z', spin = false, flange = FLANGE } = o;
  const at = (a: number): [number, number, number] =>
    axis === 'z' ? [x, y, z + a] : axis === 'x' ? [x + a, y, z] : [x, y + a, z];
  const r: [number, number, number] | undefined =
    axis === 'z' ? [Math.PI / 2, 0, 0] : axis === 'x' ? [0, 0, Math.PI / 2] : undefined;
  const disc = (a: number, dia: number, t: number, col: string, o2: Opt = {}): Part => {
    const [px, py, pz] = at(a);
    return cy(px, py, pz, dia, t, col, { ...(r ? { r } : {}), ...o2 });
  };
  const half = SPOOL_W / 2;
  // a cross of two thin spokes on the front flange: u runs across the flange, v up it (as the axis sees it)
  const bar = (su: number, sv: number): Part => {
    const [px, py, pz] = at(half + 0.001);
    const s: [number, number, number] =
      axis === 'z' ? [su, sv, 0.002] : axis === 'x' ? [0.002, sv, su] : [su, 0.002, sv];
    return b(px, py, pz, ...s, mix(flange, 1.5), {
      detail: 1,
      bevel: 0,
      ...(spin ? { spin: { axis, rpm: 12 } } : {}),
    });
  };
  return [
    disc(-(half - RING), SPOOL_D, 0.003, flange, PLASTIC),
    disc(half - RING, SPOOL_D, 0.003, flange, PLASTIC),
    disc(0, 0.19, SPOOL_W - 0.006, c, { ...PLASTIC, rough: 0.6 }),
    disc(half + 0.0005, 0.05, 0.001, HOLE, { detail: 1 }),
    disc(-half - 0.0005, 0.05, 0.001, HOLE, { detail: 1 }),
    disc(0.016, 0.1915, 0.003, mix(c, 0.82), { detail: 1 }),
    disc(-0.016, 0.1915, 0.003, mix(c, 0.82), { detail: 1 }),
    bar(0.15, 0.012),
    bar(0.012, 0.15),
  ];
}

const COLOURS: [string, string, string][] = [
  ['white', '#ecebe8', FLANGE],
  ['black', '#1c1d20', FLANGE_LIGHT],
  ['red', '#c8312b', FLANGE],
  ['blue', '#2c5fa8', FLANGE],
  ['orange', '#e8761f', FLANGE],
  ['green', '#3f8f4f', FLANGE],
  ['grey', '#8d9298', FLANGE],
];

const single = (name: string, c: string, flange: string): Def =>
  mkPrinter(
    `Filament spool, PLA ${name}, 1 kg`,
    `filament pla ${name} spool reel 3d print 1.75 refill`,
    spool(0, SPOOL_D / 2, 0, c, { flange }),
  );

const stack = (name: string, c: string, flange: string): Def =>
  mkPrinter(
    `Filament spools, PLA ${name}, stack of 3`,
    `filament pla ${name} spools reels stack pile 3d print 1.75`,
    [0, 1, 2].flatMap((i) => spool(0, SPOOL_W * (i + 0.5), 0, c, { axis: 'y', flange })),
  );

export const SPOOLS: Record<string, Def> = Object.fromEntries(
  COLOURS.flatMap(([n, c, f]) => [
    [`it_filament_pla_${n}`, single(n, c, f)],
    [`it_filament_pla_${n}_x3`, stack(n, c, f)],
  ]),
);
