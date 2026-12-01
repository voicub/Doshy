// Standalone hi-fi: stereo amplifier (lit meters and display are `glow` parts) and a turntable whose record turns while the linked entity is active.
import type { Def } from './catalog.utils';
import { LED, tech } from './catalog-items-tech-kit.utils';
import { b, BLACK_METAL, cy, PLASTIC, RUBBER, sp, STEEL, WOOD, type Opt } from './parts-kit.utils';

const HALF_PI = Math.PI / 2;
const FRONT: [number, number, number] = [HALF_PI, 0, 0];
const AMBER = '#ffb347';

/** Integrated amplifier: chassis, fascia, two big knobs, source knobs, a display and two backlit meters. */
function amp(name: string, fascia: string, knob: string): Def {
  const z = 0.1675; // fascia face
  return tech(
    `Hi-fi amplifier, ${name} {wd}`,
    'Appliances',
    `amplifier amp hifi stereo receiver av integrated vintage audio ${name}`,
    [
      ...[-0.18, 0.18].flatMap((x) =>
        [-0.12, 0.12].map((zz) => cy(x, 0.01, zz, 0.04, 0.02, '#0d0d0f', RUBBER)),
      ),
      b(0, 0.07, 0, 0.42, 0.1, 0.33, '#25272b', BLACK_METAL),
      b(0, 0.07, 0.1625, 0.43, 0.11, 0.01, fascia, { ...STEEL, bevel: 0.002 }),
      ...[-0.16, 0.16].map((x) =>
        cy(x, 0.07, z + 0.012, 0.045, 0.02, knob, { ...STEEL, r: FRONT }),
      ),
      ...[-0.1, -0.075, 0.075, 0.1].map((x) =>
        cy(x, 0.045, z + 0.008, 0.016, 0.012, knob, { ...STEEL, r: FRONT, detail: 2 }),
      ),
      b(0, 0.085, z + 0.001, 0.12, 0.03, 0.002, '#1a2a10', { glow: true }),
      ...[-0.045, 0.045].map((x) =>
        b(x, 0.045, z + 0.001, 0.05, 0.025, 0.002, AMBER, { glow: true }),
      ),
      b(0.19, 0.095, z + 0.001, 0.008, 0.008, 0.002, LED, { glow: true, detail: 2 }),
      ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) =>
        b(-0.07 + i * 0.02, 0.1205, -0.02, 0.006, 0.002, 0.2, '#101113', { detail: 1 }),
      ),
    ],
    {},
  );
}

/** Belt-drive turntable: plinth, platter, record with label, spindle, tonearm. The record and its label stripe spin at 33 rpm. */
function turntable(name: string, plinth: string, tex: Opt): Def {
  const [px, pz] = [-0.04, 0.01]; // platter centre
  const turn = { axis: 'y', rpm: 33 } as const;
  return tech(
    `Turntable with record, ${name} {wd}`,
    'Appliances',
    `turntable record player vinyl lp gramophone hifi music ${name}`,
    [
      ...[-0.18, 0.18].flatMap((x) =>
        [-0.14, 0.14].map((z) => cy(x, 0.0075, z, 0.035, 0.015, '#0d0d0f', RUBBER)),
      ),
      b(0, 0.0575, 0, 0.42, 0.085, 0.35, plinth, { ...tex, bevel: 0.004 }),
      cy(px, 0.1025, pz, 0.31, 0.015, '#2a2c30', STEEL),
      cy(px, 0.1115, pz, 0.3, 0.003, '#0d0d0f', { ...PLASTIC, rough: 0.2, spin: turn }),
      cy(px, 0.1118, pz, 0.22, 0.0008, '#1c1c20', { rough: 0.1, spin: turn, detail: 2 }),
      cy(px, 0.1135, pz, 0.1, 0.0015, '#c0392b', { spin: turn }),
      b(px, 0.1145, pz, 0.09, 0.0008, 0.012, '#f0e2b0', { spin: turn, detail: 2 }),
      cy(px, 0.1175, pz, 0.006, 0.012, '#c9ccd1', { ...STEEL, detail: 1 }),
      cy(0.15, 0.11, -0.1, 0.05, 0.03, '#2a2c30', { ...STEEL, detail: 1 }),
      // tonearm swung over the record: from the pivot at the rear right to the headshell
      b(0.085, 0.125, 0, 0.008, 0.008, 0.222, '#c9ccd1', { ...STEEL, r: [0, -0.625, 0] }),
      b(0.02, 0.122, 0.082, 0.014, 0.008, 0.022, '#1c1d20', { ...PLASTIC, r: [0, -0.625, 0] }),
      sp(0.174, 0.125, -0.13, 0.03, '#3a3d42', STEEL),
      cy(0.17, 0.1015, 0.12, 0.022, 0.003, '#c9ccd1', { ...STEEL, detail: 2 }),
      b(0.17, 0.1025, 0.15, 0.012, 0.004, 0.012, LED, { glow: true, detail: 2 }),
    ],
    {},
  );
}

export const ITEMS_TECH_HIFI: Record<string, Def> = {
  it_amp_hifi_silver: amp('silver', '#b9bcc2', '#2a2c30'),
  it_amp_hifi_black: amp('black', '#1c1d20', '#b9bcc2'),
  it_turntable_walnut: turntable('walnut', '#6b4a32', WOOD),
  it_turntable_black: turntable('black', '#1c1d20', PLASTIC),
};
