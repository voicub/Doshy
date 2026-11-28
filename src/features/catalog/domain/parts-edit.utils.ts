import type { Part } from '@/features/catalog/domain/catalog.utils';
import { fitParts, MAX_PARTS, partHalf } from '@/features/catalog/domain/custom-catalog.utils';

export type NewShape = 'box' | 'cyl' | 'sph';

const NEW_COLOURS = ['#c9a26b', '#8d9299', '#4a6b8a', '#b7503c', '#5b7a5e', '#e8e0d0'];
const NEW_SIZE: Record<NonNullable<Part['shape']> | 'box', [number, number, number]> = {
  box: [0.4, 0.4, 0.4],
  cyl: [0.3, 0.4, 0.3],
  sph: [0.3, 0.3, 0.3],
  lathe: [0.3, 0.4, 0.3],
};
export const SHAPE_NAME = {
  box: 'Box',
  cyl: 'Cylinder',
  sph: 'Ball',
  lathe: 'Turned shape',
} as const;
export const shapeOf = (p: Part) => p.shape ?? 'box';

/** The parts a new builder opens with: the draft's, fitted onto the floor, or one box. */
export function startParts(draftParts: Part[]): Part[] {
  const fit = fitParts(draftParts);
  const first: Part = { p: [0, NEW_SIZE.box[1] / 2, 0], s: [...NEW_SIZE.box], c: NEW_COLOURS[0] };
  return fit ? fit.parts : [first];
}

/** The parts with a new shape on the floor, just to the right of what is already there; unchanged at the part limit. */
export function withNewShape(parts: Part[], shape: NewShape): Part[] {
  if (parts.length >= MAX_PARTS) return parts;
  const s = NEW_SIZE[shape];
  const right = parts.reduce((m, p) => Math.max(m, p.p[0] + partHalf(p)[0]), -Infinity);
  const x = parts.length ? right + s[0] / 2 + 0.05 : 0;
  const part: Part = {
    p: [x, s[1] / 2, 0],
    s: [...s],
    c: NEW_COLOURS[parts.length % NEW_COLOURS.length],
    ...(shape === 'box' ? {} : { shape }),
  };
  return [...parts, part];
}

/** The parts with a copy of part `i` nudged aside; unchanged when there is no such part or at the part limit. */
export function withCopy(parts: Part[], i: number): Part[] {
  const p = parts[i];
  if (!p || parts.length >= MAX_PARTS) return parts;
  return [...parts, { ...p, p: [p.p[0] + 0.1, p.p[1], p.p[2] + 0.1], s: [...p.s] }];
}

/** The parts without part `i`; the last part is never removed. */
export function withoutPart(parts: Part[], i: number): Part[] {
  if (i < 0 || parts.length <= 1) return parts;
  return parts.filter((_, j) => j !== i);
}
