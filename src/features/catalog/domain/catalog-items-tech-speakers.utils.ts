// Standalone speakers: desk pair, bookshelf, floor tower, subwoofer, Bluetooth cylinder. Each has a status LED as a `glow` part so a linked media player lights it.
import type { Def, Part } from './catalog.utils';
import { LED, tech } from './catalog-items-tech-kit.utils';
import { b, cy, FAB, PLASTIC, RUBBER, sp, STEEL, WOOD, type Opt } from './parts-kit.utils';

const HALF_PI = Math.PI / 2;
const FRONT: [number, number, number] = [HALF_PI, 0, 0]; // a cylinder's axis turned to face front

/** A driver on a front baffle at (x, y) with the baffle surface at z: rubber surround, cone, dust cap. */
function driver(x: number, y: number, z: number, dia: number, cone = '#2b2d31'): Part[] {
  return [
    cy(x, y, z, dia, 0.006, '#101113', { ...RUBBER, r: FRONT }),
    cy(x, y, z + 0.0015, dia * 0.82, 0.006, cone, { ...PLASTIC, r: FRONT }),
    sp(x, y, z + 0.004, dia * 0.28, '#3a3d42', { ...STEEL, detail: 1 }),
  ];
}
const tweeter = (x: number, y: number, z: number, dia: number): Part[] => [
  cy(x, y, z, dia, 0.005, '#8a8d92', { ...STEEL, r: FRONT }),
  sp(x, y, z + 0.003, dia * 0.7, '#1c1d20', PLASTIC),
];

type Tone = { name: string; c: string; tex: Opt; grille: string };
const BLACK: Tone = {
  name: 'black',
  c: '#1c1d20',
  tex: { ...PLASTIC, rough: 0.35 },
  grille: '#101113',
};
const WHITE: Tone = {
  name: 'white',
  c: '#ecebe7',
  tex: { ...PLASTIC, rough: 0.35 },
  grille: '#d6d4cf',
};
const WALNUT: Tone = { name: 'walnut', c: '#6b4a32', tex: WOOD, grille: '#16171a' };

function deskPair(t: Tone): Def {
  const one = (x: number, main: boolean): Part[] => [
    b(x, 0.1, 0, 0.1, 0.2, 0.13, t.c, { ...t.tex, bevel: 0.005 }),
    ...driver(x, 0.07, 0.065, 0.075),
    ...tweeter(x, 0.155, 0.065, 0.026),
    ...(main
      ? [
          cy(x, 0.025, 0.066, 0.03, 0.012, '#c9ccd1', { ...STEEL, r: FRONT, detail: 2 }),
          b(x + 0.03, 0.025, 0.066, 0.004, 0.004, 0.002, LED, { glow: true }),
        ]
      : []),
    ...[-0.035, 0.035].map((dx) =>
      cy(x + dx, 0.004, 0.04, 0.02, 0.008, '#0d0d0f', { ...RUBBER, detail: 2 }),
    ),
  ];
  return tech(
    `Desk speakers 2.0 pair, ${t.name} {wd}`,
    'Appliances',
    `speakers pair stereo 2.0 desk computer pc multimedia ${t.name}`,
    [...one(-0.17, false), ...one(0.17, true)],
    {},
  );
}

function bookshelf(t: Tone): Def {
  return tech(
    `Bookshelf speaker, ${t.name} {wd}`,
    'Appliances',
    `speaker bookshelf hifi stereo monitor passive standmount ${t.name}`,
    [
      b(0, 0.16, 0, 0.19, 0.32, 0.27, t.c, { ...t.tex, bevel: 0.008 }),
      b(0, 0.16, 0.1345, 0.17, 0.3, 0.004, t.grille, { ...PLASTIC, detail: 1 }),
      ...driver(0, 0.095, 0.138, 0.15),
      ...tweeter(0, 0.245, 0.138, 0.032),
      cy(0, 0.04, -0.136, 0.04, 0.02, '#0d0d0f', { r: FRONT, detail: 1 }),
      b(0, 0.01, 0.1346, 0.006, 0.004, 0.002, LED, { glow: true }),
      ...[-0.07, 0.07].flatMap((x) =>
        [-0.1, 0.1].map((z) => cy(x, 0.002, z, 0.02, 0.004, '#0d0d0f', { ...RUBBER, detail: 2 })),
      ),
    ],
    {},
  );
}

function tower(t: Tone): Def {
  return tech(
    `Floor-standing speaker, ${t.name} {wd}`,
    'Appliances',
    `speaker tower floorstanding floor standing hifi stereo home cinema ${t.name}`,
    [
      b(0, 0.02, 0, 0.26, 0.04, 0.34, '#0d0d0f', { ...PLASTIC, bevel: 0.004 }),
      b(0, 0.52, 0, 0.21, 0.96, 0.28, t.c, { ...t.tex, bevel: 0.008 }),
      b(0, 0.52, 0.1415, 0.19, 0.92, 0.004, t.grille, { ...PLASTIC, detail: 1 }),
      ...tweeter(0, 0.9, 0.145, 0.03),
      ...driver(0, 0.74, 0.145, 0.12),
      ...driver(0, 0.5, 0.145, 0.17),
      ...driver(0, 0.28, 0.145, 0.17),
      cy(0, 0.1, -0.14, 0.05, 0.02, '#0d0d0f', { r: FRONT, detail: 1 }),
      b(0, 0.075, 0.1415, 0.008, 0.005, 0.002, LED, { glow: true }),
      ...[-0.1, 0.1].flatMap((x) =>
        [-0.14, 0.14].map((z) => cy(x, 0.004, z, 0.025, 0.008, '#8a8d92', { ...STEEL, detail: 1 })),
      ),
    ],
    { perch: false },
  );
}

function subwoofer(t: Tone): Def {
  return tech(
    `Subwoofer 10", ${t.name} {wd}`,
    'Appliances',
    `subwoofer sub bass woofer home cinema speaker active ${t.name}`,
    [
      ...[-0.13, 0.13].flatMap((x) =>
        [-0.14, 0.14].map((z) => cy(x, 0.01, z, 0.04, 0.02, '#0d0d0f', RUBBER)),
      ),
      b(0, 0.195, 0, 0.33, 0.35, 0.34, t.c, { ...t.tex, bevel: 0.01 }),
      b(0, 0.195, 0.1715, 0.31, 0.33, 0.004, t.grille, { ...PLASTIC, detail: 1 }),
      ...driver(0, 0.21, 0.175, 0.27, '#1c1d20'),
      b(0, 0.07, 0.172, 0.12, 0.025, 0.004, '#050506', { detail: 1 }),
      b(0.12, 0.07, 0.172, 0.008, 0.008, 0.003, LED, { glow: true }),
    ],
    { perch: false },
  );
}

/** Fabric-wrapped Bluetooth tube: rubber caps, three buttons on top and a light band that glows with the linked state. */
function bluetooth(name: string, body: string, cap: string): Def {
  return tech(
    `Bluetooth speaker cylinder, ${name} {wd}`,
    'Appliances',
    `speaker bluetooth portable wireless cylinder tube music ${name}`,
    [
      cy(0, 0.1, 0, 0.075, 0.2, body, FAB),
      cy(0, 0.204, 0, 0.078, 0.012, cap, { ...RUBBER, bevel: 0.003 }),
      cy(0, 0.004, 0, 0.078, 0.008, cap, RUBBER),
      cy(0, 0.17, 0, 0.0765, 0.006, LED, { glow: true }),
      ...[-0.018, 0, 0.018].map((x) =>
        cy(x, 0.211, 0.006, 0.012, 0.004, '#8a8d92', { ...STEEL, detail: 2 }),
      ),
    ],
    {},
  );
}

export const ITEMS_TECH_SPEAKERS: Record<string, Def> = {
  it_speakers_desk_black: deskPair(BLACK),
  it_speakers_desk_white: deskPair(WHITE),
  it_speaker_bookshelf_walnut: bookshelf(WALNUT),
  it_speaker_bookshelf_black: bookshelf(BLACK),
  it_speaker_bookshelf_white: bookshelf(WHITE),
  it_speaker_tower_black: tower(BLACK),
  it_speaker_tower_walnut: tower(WALNUT),
  it_subwoofer_black: subwoofer(BLACK),
  it_subwoofer_white: subwoofer(WHITE),
  it_speaker_bluetooth_black: bluetooth('black', '#1d1f23', '#2a2c30'),
  it_speaker_bluetooth_sand: bluetooth('sand', '#b9a58a', '#4a4036'),
  it_speaker_bluetooth_blue: bluetooth('blue', '#3b5a7a', '#222a33'),
};
