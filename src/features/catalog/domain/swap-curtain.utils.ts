import type { Def } from './catalog.utils';
import { curtainRigOf } from '@/features/appliances/domain/curtain.utils';
import { clothOf, type ClothRole } from '@/features/models/domain/cloth.model';
import type { Item } from '@/features/plans/domain/plan.model';

type Native = { x: number; y: number; z: number };
type Box = { w: number; d: number; h: number };
const DEG = Math.PI / 180;
const MIN_DEPTH = 0.02; // m: a curtain model is never thinner than a finger

/** A curtain is the one wall piece a model may replace: a catalog window curtain or a real-model curtain. */
export const isCurtainPiece = (item: Pick<Item, 'kind' | 'params'>, def: Def): boolean =>
  curtainRigOf(def, item.kind, item.params) !== null;

/**
 * The size a model curtain gets in the opening of the old curtain: width and height are the opening's, exactly (the cloth is stretched to the window, a model is
 * rarely the right size), and the depth keeps the model's own proportions on the tighter side, never thinner than 2 cm and never deeper than the old piece.
 * null when the model has no usable size or the opening is empty.
 */
export function fitCurtain(native: Native, box: Box): Box | null {
  const sides = [native.x, native.y, native.z, box.w, box.d, box.h];
  if (!sides.every((v) => Number.isFinite(v) && v > 0)) return null;
  const k = Math.min(box.w / native.x, box.h / native.y);
  return { w: box.w, d: Math.min(Math.max(native.z * k, MIN_DEPTH), box.d), h: box.h };
}

/**
 * The item's front (local +z, away from the wall it hangs on) in plan space. Plan y points south and `rot` turns clockwise, so local +x is
 * (cos, sin) and the front is (-sin, cos): the same axes `placement.utils.ts` and the 3D scene (`rotation y = -rot`) use.
 */
export const forwardOf = (rot: number): { x: number; y: number } => ({
  x: -Math.sin(rot * DEG),
  y: Math.cos(rot * DEG),
});

/** Where the centre goes when the depth changes from `from` to `to`, so the back face stays on the wall. */
export function flushCentre(
  item: Pick<Item, 'x' | 'y' | 'rot'>,
  from: number,
  to: number,
): { x: number; y: number } {
  const f = forwardOf(item.rot);
  const shift = (to - from) / 2;
  return { x: item.x + f.x * shift, y: item.y + f.y * shift };
}

/**
 * The role a replaced curtain keeps: a real-model curtain its own, a catalog curtain "blackout" only when it has the sun-blocking layer and no sheer one
 * (or its item links only the sun-blocking cover), else "sheer".
 */
export function clothRoleOf(item: Pick<Item, 'kind' | 'entity' | 'params'>, def: Def): ClothRole {
  const own = def.cloth ? clothOf(def.cloth, item.params) : null;
  if (own) return own.role;
  const rig = curtainRigOf(def, item.kind, item.params);
  const heavyOnly = !!rig?.blackout && !rig.sheer;
  const linkedHeavyOnly = !!item.params?.blackoutEntity && !item.entity;
  return heavyOnly || linkedHeavyOnly ? 'blackout' : 'sheer';
}
