import type { Def } from './catalog.utils';
import type { CustomPiece } from './custom-catalog.utils';
import {
  fitLamp,
  hangsFromCeiling,
  hungElevation,
  lightOfSwap,
  lightRoleOf,
} from './light-model-role.utils';
import type { LightRole, LightSpec } from './light-spec.model';
import { flushCentre } from './swap-curtain.utils';
import type { Item } from '@/features/plans/domain/plan.model';

type Dims = { w: number; d: number; h: number };
type Native = { x: number; y: number; z: number };
type Placed = Pick<Item, 'kind' | 'w' | 'd' | 'h' | 'x' | 'y' | 'rot' | 'elev'>;

/** What replacing a lamp by a model changes besides the kind: the size the model gets, the light it keeps, whether it stays on its wall, and the glowing materials. */
export type LampPlan = {
  role: LightRole;
  fit: Dims;
  light: LightSpec;
  /** The piece stays wall mounted (a sconce, a string of lights on a wall). */
  wall?: true;
  glow?: string[];
};

/**
 * The plan for replacing a lamp (a floor or table lamp, a pendant or ceiling light, a wall light, a spot or track light, a strip, fairy lights, a candle lantern) by a model:
 * fitted by the rule of its role, the light carried over (colour, intensity share, candle shimmer), a wall light kept on its wall. null when the piece is not a lamp (a TV, a
 * fireplace, a desk with LEDs: they are replaced as plain pieces) or the model has no usable size.
 */
export function planLamp(item: Placed, def: Def, native: Native, glow?: string[]): LampPlan | null {
  const role = lightRoleOf(def, item.kind);
  const fit = role && fitLamp(role, native, item);
  if (!role || !fit) return null;
  const wall = role === 'wall' || (!!def.wall && !hangsFromCeiling(item.kind, { light: { role } }));
  return {
    role,
    fit,
    light: lightOfSwap(def, role, fit),
    ...(wall ? { wall: true as const } : {}),
    ...(glow?.length ? { glow } : {}),
  };
}

/**
 * The change to the item besides kind and size: a hanging lamp (pendant, ceiling light, spot, wall light) goes where the old light was (its top never above the old piece's top,
 * so a ceiling light stays on its ceiling), a wall piece keeps its back on the wall like a curtain does; a standing lamp keeps its place and its elevation.
 */
export function lampPatch(
  item: Placed,
  def: Def,
  piece: Pick<CustomPiece, 'h' | 'd'>,
  plan: LampPlan,
): Partial<Pick<Item, 'x' | 'y' | 'elev'>> {
  const oldLightY = ((def.light?.y ?? def.h * 0.8) * item.h) / def.h;
  const elev = hungElevation(plan.role, item, oldLightY, piece.h);
  return {
    ...(elev !== undefined ? { elev } : {}),
    ...(plan.wall && piece.d !== item.d ? flushCentre(item, item.d, piece.d) : {}),
  };
}
