import type { Def, Part } from '@/features/catalog/domain/catalog.utils';
import {
  b,
  ell,
  bowlHollow,
  CERAMIC,
  cy,
  GLASS,
  item,
  MATT,
  sp,
  turned,
  WOOD,
  type Opt,
} from './catalog-items-decor-kit.utils';

// Bowls: hollow dishes you can see into, with the fruit, balls or small objects that make them read.

const SKIN: Opt = { ...MATT, rough: 0.5, bevel: 0 };

const apple = (x: number, y: number, z: number, c: string): Part[] => [
  ell(x, y, z, 0.075, 0.068, 0.075, c, SKIN),
  cy(x, y + 0.037, z, 0.004, 0.014, '#5a4429', { detail: 2 }),
];
const orange = (x: number, y: number, z: number, c = '#e8892b'): Part =>
  sp(x, y, z, 0.072, c, { ...SKIN, rough: 0.7 });
const lemon = (x: number, y: number, z: number): Part =>
  ell(x, y, z, 0.07, 0.058, 0.058, '#f1d447', { ...SKIN, r: [0, 0.4, 0] });
const pear = (x: number, y: number, z: number, c: string): Part[] => [
  ell(x, y, z, 0.07, 0.065, 0.07, c, SKIN),
  ell(x, y + 0.052, z, 0.042, 0.06, 0.042, c, SKIN),
];
const banana = (x: number, y: number, z: number, ry: number): Part[] => [
  b(x, y, z, 0.1, 0.03, 0.032, '#ecc938', { ...SKIN, bevel: 0.012, r: [0, ry, 0.0] }),
  b(x + 0.07 * Math.cos(ry), y + 0.02, z - 0.07 * Math.sin(ry), 0.06, 0.028, 0.03, '#e3c030', {
    ...SKIN,
    bevel: 0.012,
    r: [0, ry, 0.5],
  }),
];

type Bowl = { r: number; h: number; c: string; o?: Opt };
const bowlPart = ({ r, h, c, o }: Bowl): Part =>
  turned(0, 0, 0, bowlHollow(r, h), c, { ...CERAMIC, bevel: 0, ...o });
const plainBowl = (label: string, tags: string, r: number, h: number, c: string, o?: Opt): Def =>
  item('Decor', label, tags, [bowlPart({ r, h, c, o })]);

const fruitBowl = (label: string, tags: string, bowl: Bowl, fruit: Part[]): Def =>
  item('Decor', label, tags, [bowlPart(bowl), ...fruit]);

const glassBalls = (label: string, tags: string, cols: string[]): Def => {
  const ring = (n: number, r: number, y: number, off: number) =>
    Array.from({ length: n }, (_, i) => {
      const a = off + (i * 2 * Math.PI) / n;
      return sp(r * Math.cos(a), y, r * Math.sin(a), 0.045, cols[(i + n) % cols.length], {
        ...CERAMIC,
        rough: 0.1,
      });
    });
  return item('Decor', label, tags, [
    turned(0, 0, 0, bowlHollow(0.13, 0.11, 0.004, 0.008), '#dfeaf0', { ...GLASS, bevel: 0 }),
    ...ring(7, 0.085, 0.032, 0.2),
    ...ring(5, 0.045, 0.06, 0.9),
    sp(0, 0.045, 0, 0.045, cols[0], CERAMIC),
  ]);
};

const FRUIT: Record<string, Part[]> = {
  mixed: [
    ...apple(-0.05, 0.065, 0.02, '#b8362e'),
    ...apple(0.05, 0.065, 0.03, '#7aa23e'),
    orange(0.0, 0.065, -0.05),
    ...banana(-0.01, 0.12, 0.0, 0.3),
    ...apple(-0.015, 0.115, 0.05, '#c8472e'),
  ],
  citrus: [
    orange(-0.05, 0.06, 0.02),
    orange(0.05, 0.06, 0.03),
    lemon(0, 0.062, -0.05),
    lemon(-0.02, 0.115, 0.01),
    orange(0.03, 0.115, -0.015, '#e8a02b'),
    lemon(0.075, 0.062, -0.04),
  ],
  pears: [
    ...pear(-0.05, 0.065, 0.02, '#c4c24a'),
    ...pear(0.05, 0.065, 0.03, '#a8b84a'),
    ...pear(0, 0.065, -0.05, '#d1b84e'),
    ...apple(0.0, 0.125, 0.0, '#b8362e'),
  ],
};

export const ITEMS_DECOR_BOWLS: Record<string, Def> = {
  it_bowl_fruit_ceramic: fruitBowl(
    'Fruit bowl, cream ceramic 30 with fruit',
    'apples banana orange kitchen table centrepiece',
    { r: 0.15, h: 0.09, c: '#e9e2d3' },
    FRUIT.mixed,
  ),
  it_bowl_fruit_wood_citrus: fruitBowl(
    'Fruit bowl, walnut 28 with lemons and oranges',
    'citrus lemon orange kitchen centrepiece',
    { r: 0.14, h: 0.09, c: '#6b4a32', o: { ...WOOD, m: true } },
    FRUIT.citrus,
  ),
  it_bowl_fruit_stoneware_pears: fruitBowl(
    'Fruit bowl, dark stoneware 30 with pears',
    'pear apple kitchen centrepiece',
    { r: 0.15, h: 0.09, c: '#4b4f52', o: { rough: 0.6 } },
    FRUIT.pears,
  ),
  it_bowl_wood_28: plainBowl(
    'Wooden bowl, walnut 28',
    'salad serving decorative turned',
    0.14,
    0.09,
    '#6b4a32',
    { ...WOOD, m: true },
  ),
  it_bowl_wood_20: plainBowl(
    'Wooden bowl, acacia 20',
    'snack serving small turned',
    0.1,
    0.07,
    '#b98a55',
    { ...WOOD, m: true },
  ),
  it_bowl_ceramic_blue_20: plainBowl(
    'Ceramic bowl, blue glaze 20',
    'dish serving decorative',
    0.1,
    0.08,
    '#3e6f9a',
  ),
  it_bowl_ceramic_white_25: plainBowl(
    'Ceramic bowl, white 25',
    'dish serving decorative centrepiece',
    0.125,
    0.09,
    '#f1eee6',
  ),
  it_bowl_stoneware_speckled_18: plainBowl(
    'Stoneware bowl, speckled 18',
    'dish handmade decorative',
    0.09,
    0.075,
    '#d8cdb8',
    { rough: 0.6 },
  ),
  it_bowl_glass_balls_blue: glassBalls(
    'Glass bowl with decorative balls, blue 26',
    'orbs vase filler centrepiece',
    ['#3e78a8', '#7fb3d0', '#e8f0f2', '#2f5d8a'],
  ),
  it_bowl_glass_balls_amber: glassBalls(
    'Glass bowl with decorative balls, amber 26',
    'orbs vase filler centrepiece',
    ['#b8722e', '#e0b86b', '#8a4a2e', '#f1eee6'],
  ),
};
