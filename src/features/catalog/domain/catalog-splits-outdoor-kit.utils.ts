import type { Lift } from './catalog-split-kit.utils';

/** Lifts every listed part as its own item; parts listed under one kind id share one item definition (mirrored cushions look identical, so one definition serves them all). */
export const each = (kind: string, label: string, ...parts: number[]): Lift[] =>
  parts.map((i) => ({ kind, label, parts: [i] }));

/** Lifts the listed parts together as ONE item (a bottle: body and neck). */
export const group = (kind: string, label: string, ...parts: number[]): Lift => ({
  kind,
  label,
  parts,
});

/** The part indices from..to, both included. */
export const span = (from: number, to: number): number[] =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);
