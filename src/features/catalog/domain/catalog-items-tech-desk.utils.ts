// Standalone desk input gear: keyboards (key backlight and status LEDs are `glow` parts), mice, mouse mats and desk mats.
import type { Def, Part } from './catalog.utils';
import { LED, tech } from './catalog-items-tech-kit.utils';
import { b, cy, FAB, LEATHER, PLASTIC, type Opt } from './parts-kit.utils';

type Board = {
  label: string;
  tags: string;
  blocks: number[]; // widths of the key blocks left to right: main, navigation, numpad
  d: number;
  body: string;
  keys: string;
  rgb?: string; // underlight colour: a glow deck seen between the key rows plus a front light strip
};
const GAP = 0.012;
const CASE_H = 0.018;
const CAP_H = 0.008;

function keyboard(o: Board): Def {
  const inner = o.blocks.reduce((s, n) => s + n, 0) + GAP * (o.blocks.length - 1);
  const w = inner + 0.012;
  const rows = o.blocks.length === 1 ? 5 : 6; // a compact board drops the function row
  const pitch = (o.d - 0.03) / rows;
  const cap = (x: number, z: number, wd: number, c = o.keys): Part =>
    b(x, CASE_H + CAP_H / 2, z, wd, CAP_H, pitch * 0.82, c, {
      ...PLASTIC,
      bevel: 0.002,
      detail: 1,
    });
  let x0 = -inner / 2;
  const caps = o.blocks.flatMap((bw, bi) => {
    const cx = x0 + bw / 2;
    x0 += bw + GAP;
    return Array.from({ length: rows }, (_, i) => {
      const z = -o.d / 2 + 0.016 + pitch * (i + 0.5);
      // the bottom row of the main block is modifiers around a long space bar
      if (bi === 0 && i === rows - 1)
        return [
          cap(cx - bw * 0.36, z, bw * 0.24),
          cap(cx, z, bw * 0.42, '#3a3d42'),
          cap(cx + bw * 0.36, z, bw * 0.24),
        ];
      return [cap(cx, z, bw)];
    }).flat();
  });
  return tech(
    o.label,
    'Office',
    `keyboard keys typing pc computer ${o.tags}`,
    [
      b(0, CASE_H / 2, 0, w, CASE_H, o.d, o.body, { ...PLASTIC, bevel: 0.004 }),
      ...(o.rgb
        ? [
            b(0, CASE_H + 0.001, 0, w - 0.01, 0.003, o.d - 0.01, o.rgb, { glow: true }),
            b(0, CASE_H / 2, o.d / 2 + 0.0005, w * 0.9, 0.003, 0.002, o.rgb, { glow: true }),
          ]
        : [
            b(w / 2 - 0.02, CASE_H + 0.001, -o.d / 2 + 0.008, 0.004, 0.002, 0.003, LED, {
              glow: true,
            }),
          ]),
      ...caps,
    ],
    {},
  );
}

const BLACK = '#1f2024';
const KEYS_DARK = '#2e3036';
const WHITE = '#e8e8ea';
const KEYS_LIGHT = '#f4f4f2';

function mouse(body: string, tags: string, label: string, rgb?: string): Def {
  return tech(
    label,
    'Office',
    `mouse pointer computer pc wireless ${tags}`,
    [
      b(0, 0.009, 0, 0.062, 0.036, 0.108, body, { shape: 'sph', ...PLASTIC }),
      b(0, 0.0266, 0.03, 0.001, 0.002, 0.05, '#0c0c0e', { detail: 2 }),
      cy(0, 0.0268, 0.015, 0.01, 0.008, rgb ?? '#2a2a2d', {
        r: [0, 0, Math.PI / 2],
        detail: 2,
        ...(rgb ? { glow: true as const } : {}),
      }),
      ...(rgb
        ? [
            b(0, 0.024, -0.03, 0.02, 0.002, 0.02, rgb, { glow: true }),
            b(-0.031, 0.012, 0.012, 0.004, 0.008, 0.024, '#1a1a1d', { ...PLASTIC, detail: 2 }),
          ]
        : []),
    ],
    {},
  );
}

/** A flat pad: one slab, optional stitched border (detail) or a glowing rim. */
function mat(
  label: string,
  tags: string,
  [w, d, t]: [number, number, number],
  c: string,
  { rim, tex = FAB }: { rim?: string; tex?: Opt } = {},
): Def {
  const stitch = (x: number, z: number, sx: number, sz: number) =>
    b(x, t + 0.0003, z, sx, 0.0006, sz, '#d8c9a8', { detail: 2 });
  return tech(
    label,
    'Office',
    `mat pad mousepad desk mat deskpad ${tags}`,
    [
      b(0, t / 2, 0, w, t, d, c, { ...tex, bevel: 0.0008 }),
      ...(rim
        ? [
            b(0, t / 2 + 0.00025, d / 2 - 0.004, w, t + 0.0005, 0.006, rim, { glow: true }),
            b(0, t / 2 + 0.00025, -d / 2 + 0.004, w, t + 0.0005, 0.006, rim, { glow: true }),
            b(w / 2 - 0.004, t / 2 + 0.00025, 0, 0.006, t + 0.0005, d - 0.012, rim, { glow: true }),
            b(-w / 2 + 0.004, t / 2 + 0.00025, 0, 0.006, t + 0.0005, d - 0.012, rim, {
              glow: true,
            }),
          ]
        : [
            stitch(0, d / 2 - 0.01, w - 0.02, 0.001),
            stitch(0, -d / 2 + 0.01, w - 0.02, 0.001),
            stitch(w / 2 - 0.01, 0, 0.001, d - 0.02),
            stitch(-w / 2 + 0.01, 0, 0.001, d - 0.02),
          ]),
    ],
    {},
  );
}

export const ITEMS_TECH_DESK: Record<string, Def> = {
  it_keyboard_full_black: keyboard({
    label: 'Keyboard full size with numpad, black',
    tags: 'full size numpad black office',
    blocks: [0.295, 0.05, 0.075],
    d: 0.135,
    body: BLACK,
    keys: KEYS_DARK,
  }),
  it_keyboard_full_white: keyboard({
    label: 'Keyboard full size with numpad, white',
    tags: 'full size numpad white office',
    blocks: [0.295, 0.05, 0.075],
    d: 0.135,
    body: WHITE,
    keys: KEYS_LIGHT,
  }),
  it_keyboard_tkl_black: keyboard({
    label: 'Keyboard tenkeyless, black',
    tags: 'tenkeyless tkl 80 percent black',
    blocks: [0.295, 0.05],
    d: 0.135,
    body: BLACK,
    keys: KEYS_DARK,
  }),
  it_keyboard_mech_rgb_tkl: keyboard({
    label: 'Mechanical keyboard tenkeyless, RGB',
    tags: 'mechanical gaming rgb backlit tenkeyless tkl switches black',
    blocks: [0.295, 0.05],
    d: 0.14,
    body: '#15161a',
    keys: '#202228',
    rgb: '#7a3cff',
  }),
  it_keyboard_compact_white: keyboard({
    label: 'Compact keyboard 75 percent, white',
    tags: 'compact 75 percent 65 percent small wireless bluetooth white',
    blocks: [0.31],
    d: 0.12,
    body: WHITE,
    keys: KEYS_LIGHT,
  }),
  it_mouse_office_black: mouse('#1f2024', 'office ergonomic black', 'Mouse, wireless black'),
  it_mouse_office_white: mouse('#e8e8ea', 'office ergonomic white', 'Mouse, wireless white'),
  it_mouse_gaming_rgb: mouse('#15161a', 'gaming rgb black', 'Gaming mouse, RGB', '#7a3cff'),
  it_mouse_mat_cloth: mat(
    'Mouse mat, grey cloth {wd}',
    'mouse mat cloth grey small',
    [0.25, 0.21, 0.003],
    '#3a3d44',
  ),
  it_desk_mat_leather: mat(
    'Desk mat, tan leather {wd}',
    'desk mat leather tan brown large',
    [0.8, 0.35, 0.003],
    '#8a5a3c',
    { tex: LEATHER },
  ),
  it_desk_mat_felt_xl: mat(
    'Desk mat XL, grey felt {wd}',
    'desk mat felt grey xl large',
    [0.9, 0.4, 0.004],
    '#6b6f76',
  ),
  it_mouse_mat_rgb: mat(
    'Gaming mouse mat, RGB rim {wd}',
    'mouse mat gaming rgb glow led large',
    [0.8, 0.3, 0.004],
    '#17181c',
    { rim: '#7a3cff' },
  ),
};
