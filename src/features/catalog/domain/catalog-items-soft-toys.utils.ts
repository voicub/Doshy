// Small stuffed toys as separate items: sitting teddy bears and bunnies in a few sizes and colours.
import type { Def, Part } from './catalog.utils';
import { b, sp, FAB, type Opt } from './parts-kit.utils';
import { defs, mk, shade } from './catalog-items-soft-kit.utils';

const ball = (
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
  c: string,
  o: Opt = {},
): Part => b(x, y, z, sx, sy, sz, c, { ...FAB, rough: 1, shape: 'sph', ...o });

/** Sitting teddy bear; `k` scales a 28 cm bear. */
function teddy(k: number, c: string, col: string): Def {
  const belly = shade(c, 0.3);
  const eye = '#1c1a19';
  const s = (n: number) => n * k;
  return mk(
    `Teddy bear, ${col} ${Math.round(k * 28)} cm`,
    'Decor',
    [
      ball(0, s(0.075), 0, s(0.15), s(0.15), s(0.13), c), // seat and legs
      ball(0, s(0.13), 0, s(0.15), s(0.15), s(0.12), c),
      ball(0, s(0.12), s(0.03), s(0.09), s(0.1), s(0.07), belly, { detail: 1 }),
      ball(-s(0.07), s(0.03), s(0.07), s(0.06), s(0.05), s(0.09), c), // feet
      ball(s(0.07), s(0.03), s(0.07), s(0.06), s(0.05), s(0.09), c),
      ball(-s(0.085), s(0.13), s(0.02), s(0.05), s(0.1), s(0.05), c), // arms
      ball(s(0.085), s(0.13), s(0.02), s(0.05), s(0.1), s(0.05), c),
      ball(0, s(0.2), 0, s(0.12), s(0.11), s(0.1), c), // head
      ball(-s(0.05), s(0.255), 0, s(0.04), s(0.04), s(0.03), c), // ears
      ball(s(0.05), s(0.255), 0, s(0.04), s(0.04), s(0.03), c),
      ball(0, s(0.19), s(0.045), s(0.05), s(0.04), s(0.04), belly, { detail: 1 }), // muzzle
      sp(0, s(0.2), s(0.067), s(0.015), eye, { detail: 2 }),
      sp(-s(0.027), s(0.22), s(0.046), s(0.011), eye, { detail: 2 }),
      sp(s(0.027), s(0.22), s(0.046), s(0.011), eye, { detail: 2 }),
    ],
    'teddy bear plush stuffed toy soft toy kids children nursery',
  );
}

/** Sitting bunny with long ears; `k` scales a 33 cm bunny. */
function bunny(k: number, c: string, col: string): Def {
  const s = (n: number) => n * k;
  const inner = shade(c, -0.12);
  return mk(
    `Bunny plush, ${col} ${Math.round(k * 33)} cm`,
    'Decor',
    [
      ball(0, s(0.075), 0, s(0.15), s(0.15), s(0.13), c),
      ball(-s(0.04), s(0.02), s(0.07), s(0.05), s(0.04), s(0.09), c),
      ball(s(0.04), s(0.02), s(0.07), s(0.05), s(0.04), s(0.09), c),
      ball(0, s(0.18), s(0.01), s(0.11), s(0.1), s(0.1), c),
      ball(-s(0.03), s(0.265), 0, s(0.04), s(0.14), s(0.03), c, { r: [0, 0, 0.08] }), // ears
      ball(s(0.03), s(0.265), 0, s(0.04), s(0.14), s(0.03), c, { r: [0, 0, -0.08] }),
      ball(-s(0.03), s(0.265), s(0.012), s(0.022), s(0.1), s(0.01), inner, { detail: 1 }),
      ball(s(0.03), s(0.265), s(0.012), s(0.022), s(0.1), s(0.01), inner, { detail: 1 }),
      sp(0, s(0.05), -s(0.065), s(0.05), shade(c, 0.35), FAB), // tail
      sp(0, s(0.175), s(0.058), s(0.014), '#d9a3a0', { detail: 2 }),
      sp(-s(0.025), s(0.19), s(0.05), s(0.01), '#1c1a19', { detail: 2 }),
      sp(s(0.025), s(0.19), s(0.05), s(0.01), '#1c1a19', { detail: 2 }),
    ],
    'bunny rabbit plush stuffed toy soft toy easter kids children nursery',
  );
}

export const ITEMS_SOFT_TOYS: Record<string, Def> = defs([
  ['toy_teddy_brown_28', teddy(1, '#a8764a', 'brown')],
  ['toy_teddy_cream_28', teddy(1, '#e6d9bd', 'cream')],
  ['toy_teddy_grey_45', teddy(1.6, '#9a9da1', 'grey')],
  ['toy_teddy_brown_67', teddy(2.4, '#8a5a36', 'brown')],
  ['toy_bunny_white_33', bunny(1, '#f2efe8', 'white')],
  ['toy_bunny_grey_33', bunny(1, '#a9acb0', 'grey')],
  ['toy_bunny_pink_50', bunny(1.5, '#e3b6ad', 'pink')],
]);
