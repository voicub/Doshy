import { SKIN_REP, parseSkinRef, type SkinMaterial, type SkinProjection } from './model-skin.utils';
import { lookOf } from './model-skin-looks.utils';

// What the Textures controls do to one material's skin, apart from drawing them. Pure.

export type UvHealth = 'ok' | 'missing' | 'degenerate';

const FALLBACK_TILE_M = 1;

const clampRep = (v: number): number =>
  Math.min(SKIN_REP.max, Math.max(SKIN_REP.min, Number(v.toPrecision(3))));

/** Metres one picture covers in box mode: a look's own tile, a Poly Haven texture's real size from its header, else 1 m (a photo or an upload has no real size). */
export function tileMetres(tex: string, scaleM?: number): number {
  const ref = parseSkinRef(tex);
  if (ref?.type === 'look') return lookOf(ref.id)?.tileM ?? FALLBACK_TILE_M;
  if (ref?.type === 'mat' && scaleM && scaleM > 0) return scaleM;
  return FALLBACK_TILE_M;
}

/** The repeat a picture starts with: per UV square in `uv` mode (one picture), per metre in `box` mode (one tile's real size). */
export function startRep(tex: string, proj: SkinProjection, scaleM?: number): [number, number] {
  if (proj === 'uv') return [1, 1];
  const r = clampRep(1 / tileMetres(tex, scaleM));
  return [r, r];
}

/** A picture newly chosen for a material: untouched settings, and box mapping when the model's own mapping cannot carry it. */
export function freshSkin(tex: string, uv: UvHealth, scaleM?: number): SkinMaterial {
  const proj: SkinProjection = uv === 'ok' ? 'uv' : 'box';
  return { tex, rep: startRep(tex, proj, scaleM), ...(proj === 'box' ? { proj } : {}) };
}

/** The same picture mapped the other way, with the repeat that way's start (the two repeats do not mean the same thing). */
export function withProjection(
  m: SkinMaterial,
  proj: SkinProjection,
  scaleM?: number,
): SkinMaterial {
  const { proj: _old, ...rest } = m;
  return { ...rest, rep: startRep(m.tex, proj, scaleM), ...(proj === 'box' ? { proj } : {}) };
}

// The repeat sliders run on a log scale (0.02 to 100 times) so a fine step near 1 and a coarse one near 100 both feel right. In box mode the slider is a SIZE
// (the opposite of the repeat), so dragging right makes the picture bigger in both modes of thinking.
const LO = Math.log10(SKIN_REP.min);
const HI = Math.log10(SKIN_REP.max);
export const REP_SLIDER = { min: LO, max: HI, step: 0.01 } as const;

/** The slider position of a repeat. */
export function repToSlider(rep: number, proj: SkinProjection): number {
  const p = Math.log10(Math.min(SKIN_REP.max, Math.max(SKIN_REP.min, rep)));
  return proj === 'box' ? LO + HI - p : p;
}

/** The repeat at a slider position (the inverse of `repToSlider`). */
export function sliderToRep(pos: number, proj: SkinProjection): number {
  const p = Math.min(HI, Math.max(LO, pos));
  return clampRep(10 ** (proj === 'box' ? LO + HI - p : p));
}

/** What a repeat reads as: "2.5 across" per UV square, or the picture's size ("40 cm", "1.2 m") in box mode. */
export function repText(rep: number, proj: SkinProjection): string {
  if (proj === 'uv') return `${Number(rep.toPrecision(3))} across`;
  const cm = 100 / rep;
  return cm >= 100 ? `${Number((cm / 100).toPrecision(3))} m` : `${Number(cm.toPrecision(3))} cm`;
}

/** The skin with X and/or Y repeat changed; `linked` sets both to the same value. */
export function withRep(
  m: SkinMaterial,
  axis: 0 | 1,
  value: number,
  linked: boolean,
): SkinMaterial {
  const [x, y] = m.rep ?? [1, 1];
  const v = clampRep(value);
  return { ...m, rep: linked ? [v, v] : axis === 0 ? [v, y] : [x, v] };
}
