import type { Def, Part } from '@/features/catalog/domain/catalog.utils';
import { b, item, LEATHER, MATT, PAPER, turnXZ, type Opt } from './catalog-items-decor-kit.utils';

// Books on shelves, in rows and piles, standing, lying or leaning. Every item is one object that can stand on a shelf, a desk, a bed or the floor; sizes are real trade formats.

export type Book = { t: number; h: number; d: number; c: string; band?: string };
export const HARD: Opt = { ...LEATHER, bevel: 0.002 };
export const PAGES: Opt = { ...MATT, bevel: 0 };

/** A hardback standing on `y`, spine to the front. Cover board, the page block showing 2 mm at the back (fore edge) and an optional gold spine band. */
const upright = (x: number, y: number, z: number, k: Book): Part[] => [
  b(x, y + k.h / 2, z, k.t, k.h, k.d, k.c, HARD),
  b(x, y + k.h / 2, z - 0.003, k.t - 0.006, k.h - 0.008, k.d - 0.002, PAPER, PAGES),
  ...(k.band
    ? [
        b(x, y + k.h * 0.78, z + k.d / 2 + 0.0005, k.t * 0.84, 0.014, 0.001, k.band, { detail: 2 }),
        b(x, y + k.h * 0.2, z + k.d / 2 + 0.0005, k.t * 0.84, 0.006, 0.001, k.band, { detail: 2 }),
      ]
    : []),
];

/** A book lying on `y`, spine to the front, turned `ry` about its centre; the page block pokes 1.5 mm out of the three open sides. */
export const lying = (x: number, y: number, z: number, k: Book, ry = 0): Part[] => {
  const [ox, oz] = turnXZ(ry, 0, -0.003);
  const [bx, bz] = turnXZ(ry, 0, k.d / 2 + 0.0005);
  return [
    b(x, y + k.t / 2, z, k.h, k.t, k.d, k.c, { ...HARD, r: [0, ry, 0] }),
    b(x + ox, y + k.t / 2, z + oz, k.h + 0.003, k.t - 0.008, k.d - 0.002, PAPER, {
      ...PAGES,
      r: [0, ry, 0],
    }),
    ...(k.band
      ? [
          b(x + bx, y + k.t / 2, z + bz, k.h * 0.6, k.t * 0.5, 0.001, k.band, {
            detail: 2,
            r: [0, ry, 0],
          }),
        ]
      : []),
  ];
};

/** A book leaning right on its bottom edge at `a` radians: the lowest corner stands on `y`. */
const leaning = (x: number, y: number, z: number, k: Book, a: number): Part[] => {
  const lift = (k.t / 2) * Math.sin(a) + (k.h / 2) * Math.cos(a);
  return [
    b(x, y + lift, z, k.t, k.h, k.d, k.c, { ...HARD, r: [0, 0, -a] }),
    b(x, y + lift, z - 0.003, k.t - 0.006, k.h - 0.008, k.d - 0.002, PAPER, {
      ...PAGES,
      r: [0, 0, -a],
    }),
  ];
};

/** Books side by side from x0 along +x. */
const row = (x0: number, books: Book[]): Part[] => {
  let x = x0;
  return books.flatMap((k) => {
    const at = x + k.t / 2;
    x += k.t + 0.001;
    return upright(at, 0, 0, k);
  });
};

/** Books stacked from the bottom; each may be turned a few degrees and nudged sideways, like a pile that was not squared up. */
export const pile = (books: (Book & { ry?: number; dx?: number })[]): Part[] => {
  let y = 0;
  return books.flatMap((k) => {
    const at = y;
    y += k.t;
    return lying(k.dx ?? 0, at, 0, k, k.ry);
  });
};

export const bk = (t: number, h: number, d: number, c: string, band?: string): Book => ({
  t,
  h,
  d,
  c,
  band,
});
const GOLD = '#c9a24a';
const EARTH = ['#7a3b2e', '#2f4a5c', '#c8a24a', '#4f6b4a', '#8a6a4a', '#d9c9a8', '#3a3a42'];
const BRIGHT = ['#c0392b', '#2e6da4', '#e0a82e', '#3f8f5a', '#e7e2d6', '#6a3d8f', '#d9733a'];
const MONO = ['#26282c', '#4a4d52', '#8b8d90', '#d8d4c8', '#f1eee6', '#6b6459', '#33363b'];
const HS = [0.24, 0.21, 0.27, 0.19, 0.25, 0.22, 0.28, 0.2, 0.26, 0.23];
const TS = [0.032, 0.026, 0.04, 0.022, 0.034, 0.028, 0.045, 0.02, 0.03, 0.036];
const shelfRow = (n: number, pal: string[], band: string): Book[] =>
  Array.from({ length: n }, (_, i) =>
    bk(
      TS[i % 10],
      HS[(i * 3) % 10],
      0.16 + (i % 3) * 0.01,
      pal[i % pal.length],
      i % 3 === 0 ? band : undefined,
    ),
  );

const single = (label: string, tags: string, k: Book): Def =>
  item('Decor', label, tags, upright(0, 0, 0, k));
const flat = (label: string, tags: string, k: Book, ry = 0): Def =>
  item('Decor', label, tags, lying(0, 0, 0, k, ry));

export const ITEMS_DECOR_BOOKS: Record<string, Def> = {
  it_book_upright_navy: single(
    'Book, hardback upright, navy 16 x 24',
    'novel hardcover standing',
    bk(0.032, 0.24, 0.16, '#2f4a5c', GOLD),
  ),
  it_book_upright_oxblood: single(
    'Book, hardback upright, oxblood 15 x 22',
    'novel hardcover standing classic red',
    bk(0.036, 0.22, 0.15, '#6e2f2f', GOLD),
  ),
  it_book_upright_forest: single(
    'Book, hardback upright, green 20 x 29',
    'art book cookbook tall standing',
    bk(0.03, 0.29, 0.2, '#3f6b4a', '#efe9dc'),
  ),
  it_book_paperback_upright: single(
    'Paperback, upright 11 x 18',
    'novel soft cover pocket',
    bk(0.024, 0.18, 0.11, '#d9a02c', '#2a2d33'),
  ),
  it_book_lying_ochre: flat(
    'Book, thick hardback lying, ochre 24 x 16',
    'novel hardcover flat',
    bk(0.054, 0.24, 0.16, '#c8a24a', '#7a3b2e'),
    0.12,
  ),
  it_book_lying_grey: flat(
    'Book, hardback lying, grey 28 x 20',
    'coffee table photo book flat',
    bk(0.058, 0.28, 0.2, '#6b6e72', '#f1eee6'),
    -0.1,
  ),
  it_books_row_5_earth: item(
    'Decor',
    'Books, row of 5, earth tones',
    'shelf row library hardcovers',
    row(0, shelfRow(5, EARTH, GOLD)),
  ),
  it_books_row_5_bright: item(
    'Decor',
    'Books, row of 5, bright spines',
    'shelf row library colourful',
    row(0, shelfRow(5, BRIGHT, '#efe9dc')),
  ),
  it_books_row_10_mixed: item(
    'Decor',
    'Books, row of 10, mixed spines',
    'shelf row library hardcovers bookshelf fill',
    row(0, shelfRow(10, EARTH.slice(1).concat(BRIGHT.slice(0, 3)), GOLD)),
  ),
  it_books_row_10_mono: item(
    'Decor',
    'Books, row of 10, black and white',
    'shelf row library monochrome neutral',
    row(0, shelfRow(10, MONO, '#efe9dc')),
  ),
  it_books_leaning_3: item('Decor', 'Books, three leaning', 'shelf lean slanted bookend', [
    ...upright(-0.035, 0, 0, bk(0.034, 0.25, 0.17, '#4f6b4a', GOLD)),
    ...upright(0, 0, 0, bk(0.03, 0.23, 0.16, '#8a6a4a')),
    ...leaning(0.115, 0, 0, bk(0.028, 0.22, 0.15, '#7a3b2e', GOLD), 0.3),
  ]),
  it_books_stack_3: item(
    'Decor',
    'Books, stack of three',
    'pile hardcovers coffee table',
    pile([
      { ...bk(0.04, 0.26, 0.19, '#2f4a5c', GOLD), ry: 0.05 },
      { ...bk(0.032, 0.22, 0.16, '#c8a24a', '#7a3b2e'), ry: -0.08, dx: 0.01 },
      { ...bk(0.028, 0.19, 0.14, '#7a3b2e', GOLD), ry: 0.12 },
    ]),
  ),
  it_books_stack_3_light: item(
    'Decor',
    'Books, stack of three, light covers',
    'pile hardcovers neutral cream',
    pile([
      { ...bk(0.045, 0.3, 0.22, '#d8d4c8', '#26282c'), ry: -0.04 },
      { ...bk(0.03, 0.24, 0.17, '#8fae8b', '#efe9dc'), ry: 0.07 },
      { ...bk(0.025, 0.2, 0.14, '#e7e2d6', '#4a4d52'), ry: -0.1, dx: -0.01 },
    ]),
  ),
  it_books_stack_5: item(
    'Decor',
    'Books, stack of five',
    'pile hardcovers tall stack',
    pile([
      { ...bk(0.05, 0.3, 0.22, '#3a3a42', GOLD), ry: 0.03 },
      { ...bk(0.038, 0.26, 0.19, '#6e2f2f', GOLD), ry: -0.06 },
      { ...bk(0.03, 0.23, 0.16, '#4f6b4a', '#efe9dc'), ry: 0.09, dx: 0.01 },
      { ...bk(0.034, 0.2, 0.15, '#c8a24a', '#2a2d33'), ry: -0.12 },
      { ...bk(0.022, 0.17, 0.12, '#2f4a5c', GOLD), ry: 0.05 },
    ]),
  ),
  it_books_stack_5_bright: item(
    'Decor',
    'Books, stack of five, bright',
    'pile colourful paperbacks tall stack',
    pile([
      { ...bk(0.04, 0.27, 0.2, '#2e6da4', '#efe9dc'), ry: -0.05 },
      { ...bk(0.032, 0.24, 0.17, '#e0a82e', '#2a2d33'), ry: 0.08 },
      { ...bk(0.03, 0.22, 0.16, '#c0392b', '#efe9dc'), ry: -0.1 },
      { ...bk(0.026, 0.2, 0.14, '#3f8f5a', '#efe9dc'), ry: 0.06, dx: -0.01 },
      { ...bk(0.02, 0.17, 0.12, '#e7e2d6', '#2a2d33'), ry: -0.04 },
    ]),
  ),
  it_book_coffee_table_large: flat(
    'Coffee table book, large 30 x 38',
    'art photography hardcover big book',
    bk(0.055, 0.38, 0.3, '#e7e2d6', '#26282c'),
    0.06,
  ),
  it_book_coffee_table_dark: flat(
    'Coffee table book, large, black 28 x 36',
    'art photography hardcover big book',
    bk(0.058, 0.36, 0.28, '#26282c', GOLD),
    -0.05,
  ),
  it_journal_leather: single(
    'Journal, leather with ribbon 15 x 21',
    'notebook diary planner notes',
    bk(0.028, 0.21, 0.15, '#8a5a3a', undefined),
  ),
};
