import type { Def, Part } from '@/features/catalog/domain/catalog.utils';
import {
  b,
  BLACK,
  BRASS,
  BRASS_OPT,
  item,
  MATT,
  PAPER,
  WOOD,
} from './catalog-items-decor-kit.utils';
import { bk, HARD, PAGES, pile } from './catalog-items-decor-books.utils';

// Paper goods and boxed games: open and face-down books, notebooks, magazines, newspapers, board games and a puzzle.

const magazines = (): Part[] => {
  const cols = [
    '#d4503c',
    '#e9e3d3',
    '#3a6f9a',
    '#e0b13a',
    '#2a2d33',
    '#8fae8b',
    '#c46a8a',
    '#f0efe9',
    '#d9733a',
    '#4c8b73',
  ];
  return cols.flatMap((c, i) => {
    const ry = ((i % 5) - 2) * 0.09;
    const y = i * 0.0062;
    return [
      b(0, y + 0.003, 0, 0.215, 0.006, 0.285, c, { ...MATT, bevel: 0.001, r: [0, ry, 0] }),
      b(0, y + 0.0062, 0, 0.17, 0.0005, 0.06, PAPER, { detail: 2, r: [0, ry, 0] }),
    ];
  });
};

const newspapers = (): Part[] => [
  ...[0, 1, 2].flatMap((i) => [
    b(0, 0.012 + i * 0.024, 0, 0.3, 0.022, 0.2, i === 1 ? '#e4dfd0' : '#d8d3c3', {
      ...MATT,
      bevel: 0.002,
      r: [0, (i - 1) * 0.06, 0],
    }),
    b(-0.07 + i * 0.04, 0.0236 + i * 0.024, -0.02, 0.1, 0.0008, 0.06, '#8d8a82', {
      detail: 2,
      r: [0, (i - 1) * 0.06, 0],
    }),
  ]),
  // twine: one strap over the top and one down each end of the pile
  b(0, 0.0725, 0, 0.006, 0.004, 0.21, '#a58a5e', { tex: 'fabric', rough: 0.95, detail: 2 }),
  ...[-1, 1].map((s) =>
    b(0, 0.036, s * 0.1035, 0.006, 0.074, 0.004, '#a58a5e', {
      tex: 'fabric',
      rough: 0.95,
      detail: 2,
    }),
  ),
];

const gameBox = (
  w: number,
  th: number,
  d: number,
  c: string,
  band: string,
  y: number,
  ry: number,
): Part[] => [
  b(0, y + th / 2, 0, w, th, d, c, { ...MATT, bevel: 0.003, r: [0, ry, 0] }),
  b(0, y + th * 0.82, 0, w + 0.004, th * 0.3, d + 0.004, c, {
    ...MATT,
    bevel: 0.002,
    detail: 1,
    r: [0, ry, 0],
  }),
  b(0, y + th + 0.0005, 0, w * 0.6, 0.001, d * 0.5, band, { detail: 2, r: [0, ry, 0] }),
];
const games = (n: number): Part[] => {
  const g: [number, number, number, string, string, number][] = [
    [0.4, 0.07, 0.28, '#2f5d8a', '#e0b13a', 0.02],
    [0.34, 0.06, 0.25, '#b8432f', '#f1eee6', -0.05],
    [0.37, 0.05, 0.37, '#3f7a52', '#f1eee6', 0.06],
    [0.3, 0.055, 0.22, '#d9a02c', '#2a2d33', -0.03],
    [0.26, 0.05, 0.2, '#6a3d8f', '#f1eee6', 0.04],
  ];
  let y = 0;
  return g.slice(0, n).flatMap(([w, th, d, c, band, ry]) => {
    const at = y;
    y += th;
    return gameBox(w, th, d, c, band, at, ry);
  });
};

const puzzle = (): Part[] => [
  b(0, 0.03, 0, 0.38, 0.06, 0.27, '#f1eee6', { ...MATT, bevel: 0.003 }),
  b(0, 0.0605, 0, 0.35, 0.001, 0.24, '#8fc4e6', { detail: 1 }),
  b(0, 0.0612, 0.05, 0.35, 0.001, 0.14, '#6f9d4f', { detail: 1 }),
  b(0.06, 0.0618, 0.08, 0.2, 0.001, 0.08, '#4d7d3d', { detail: 1 }),
  b(-0.08, 0.0624, -0.03, 0.08, 0.001, 0.05, '#e9d9a0', { detail: 1 }),
  b(-0.1, 0.0615, -0.06, 0.05, 0.001, 0.035, '#f2c14e', { detail: 1 }),
  b(0, 0.0618, -0.12, 0.35, 0.001, 0.012, '#2a2d33', { detail: 1 }),
];

// A reading rest: base plate, a panel tilted back 0.28 rad and a front lip. Everything on the panel sits `o` m off its face along the normal.
const TILT = 0.28;
const onPanel = (o: number): [number, number] => [
  0.02 + 0.15 * Math.cos(TILT) + o * Math.sin(TILT),
  -0.02 - 0.15 * Math.sin(TILT) + o * Math.cos(TILT),
];
const openOnStand = (): Part[] => {
  const wood = { ...WOOD, bevel: 0.004 };
  const [py, pz] = onPanel(0);
  const [cy0, cz0] = onPanel(0.008);
  const [gy, gz] = onPanel(0.016);
  return [
    b(0, 0.01, 0, 0.34, 0.02, 0.16, '#8a5a3a', { ...wood, m: true }),
    b(0, py, pz, 0.34, 0.3, 0.012, '#8a5a3a', { ...wood, m: true, r: [-TILT, 0, 0] }),
    b(0, 0.0325, 0.004, 0.34, 0.025, 0.012, '#8a5a3a', { ...wood, m: true }),
    b(0, cy0, cz0, 0.29, 0.26, 0.004, '#2f4a5c', { ...HARD, r: [-TILT, 0, 0] }),
    ...[-1, 1].map((s) =>
      b(s * 0.0685, gy, gz, 0.135, 0.25, 0.012, PAPER, { ...PAGES, r: [-TILT, 0, 0] }),
    ),
    b(0, gy + 0.0035, gz + 0.001, 0.003, 0.25, 0.012, '#9d9484', { detail: 2, r: [-TILT, 0, 0] }),
  ];
};

// Two covers propped as a roof, 45 degrees each, page blocks hanging underneath.
const faceDown = (): Part[] =>
  [-1, 1].flatMap((s) => [
    b(s * 0.0495, 0.051, 0, 0.14, 0.006, 0.22, '#8a4a3a', { ...HARD, r: [0, 0, -s * 0.78] }),
    b(s * 0.0495 - s * 0.005, 0.046, 0, 0.125, 0.006, 0.21, PAPER, {
      ...PAGES,
      r: [0, 0, -s * 0.78],
    }),
  ]);

export const ITEMS_DECOR_PAPER: Record<string, Def> = {
  it_book_open_stand: item(
    'Decor',
    'Open book on a wooden stand',
    'cookbook reading rest recipe',
    openOnStand(),
  ),
  it_book_face_down: item(
    'Decor',
    'Book, open face down',
    'reading spine up tent paused',
    faceDown(),
  ),
  it_notebooks_stack_3: item(
    'Decor',
    'Notebooks, stack of three with a pen',
    'notepad journal pen desk stationery',
    [
      ...pile([
        { ...bk(0.022, 0.21, 0.15, '#2a2d33'), ry: 0.04 },
        { ...bk(0.018, 0.2, 0.145, '#c46a3a'), ry: -0.07 },
        { ...bk(0.016, 0.2, 0.145, '#8fae8b'), ry: 0.1 },
      ]),
      b(0.02, 0.0595, 0.0, 0.007, 0.007, 0.15, BLACK, { tex: 'plastic', r: [0, 0.4, 0] }),
      b(0.02, 0.0595, 0, 0.003, 0.003, 0.04, BRASS, { ...BRASS_OPT, detail: 2, r: [0, 0.4, 0] }),
    ],
  ),
  it_magazines_fanned: item(
    'Decor',
    'Magazines, fanned stack of ten',
    'periodicals glossy coffee table',
    magazines(),
  ),
  it_newspapers_bundle: item(
    'Decor',
    'Newspapers, folded bundle tied with string',
    'press paper daily weekend',
    newspapers(),
  ),
  it_board_games_stack_3: item(
    'Decor',
    'Board games, stack of three',
    'boxes family games',
    games(3),
  ),
  it_board_games_stack_5: item(
    'Decor',
    'Board games, stack of five',
    'boxes family games shelf',
    games(5),
  ),
  it_puzzle_box: item('Decor', 'Jigsaw puzzle box 38 x 27', 'puzzle 1000 pieces game', puzzle()),
};
