import type { Def } from './catalog.utils';
import {
  cleanPiece,
  cleanText,
  MAX_PACK_TEXT,
  newKind,
  type CustomPiece,
  type SketchfabSource,
} from './custom-catalog.utils';
import { isCarKind } from '@/features/cars/domain/cars.utils';
import type { ModelStats } from '@/features/models/domain/model-finder.model';
import { formatBytes, formatCount } from '@/features/models/domain/model-budget.utils';
import type { Item } from '@/features/plans/domain/plan.model';
import { clothRoleOf, fitCurtain, flushCentre, isCurtainPiece } from './swap-curtain.utils';
import { lightRoleOf } from './light-model-role.utils';
import { lampPatch, planLamp } from './swap-light.utils';

type Dims = { w: number; d: number; h: number };
type Native = { x: number; y: number; z: number };

const MM = 1000;

/**
 * Why a placed piece cannot be replaced by a model, or null when it can. A model is a plain standing object: pieces that do more (cars, wall
 * pieces, stairs, columns, sit-stand desks, animals, racks and what is screwed into them) keep their own look and behaviour. Two wall pieces may be
 * replaced: a curtain (the model then opens, closes and sways like cloth) and a light (a sconce, a ceiling light, a string of lights: it stays a light).
 */
export function swapProblem(
  item: Pick<Item, 'kind' | 'mount' | 'params'>,
  def: Def,
): string | null {
  if (def.car || isCarKind(item.kind))
    return 'Cars have their own exact models: open the car and press "Make this car look exact".';
  const wall = def.wall && !isCurtainPiece(item, def) && !lightRoleOf(def, item.kind);
  const special =
    wall || def.pillar || def.stair || def.lift || def.critter || def.rack || def.gear;
  if (special || item.mount)
    return 'This piece does more than stand there, so it keeps its own look.';
  return null;
}

/**
 * The size a model gets so it fits inside `box` without being stretched: one scale for all three sides, the tightest side wins, rounded
 * down to a millimetre. null when the model has no usable size or the box is empty (nothing sensible to fit).
 */
export function fitToFootprint(native: Native, box: Dims): Dims | null {
  const sides = [native.x, native.y, native.z, box.w, box.d, box.h];
  if (!sides.every((v) => Number.isFinite(v) && v > 0)) return null;
  const k = Math.min(box.w / native.x, box.d / native.z, box.h / native.y);
  const r = (v: number) => Math.max(0.01, Math.floor(v * k * MM) / MM);
  return { w: r(native.x), d: r(native.z), h: r(native.y) };
}

export type SwapInput = {
  /** The placed piece being replaced: its own size is the box the model must fit in (the user may have resized it). */
  item: Pick<
    Item,
    'kind' | 'mount' | 'w' | 'd' | 'h' | 'x' | 'y' | 'rot' | 'elev' | 'entity' | 'params'
  >;
  def: Def;
  native: Native;
  model: NonNullable<CustomPiece['model']>;
  name: string;
  source: SketchfabSource;
  thumb?: string;
  kind?: string;
  now?: number;
  /** The materials of the model that glow when the piece is a lamp (keys of `materialKeys`); the form picks them from the model's own names. */
  glow?: string[];
};

/**
 * The new piece and the change to the placed item: only the kind and the size change, so position, turn, level, entity, height and the rest stay.
 * A curtain also moves along its own front by half the change of depth, so its back face stays on the wall.
 */
export type Swap = {
  piece: CustomPiece;
  patch: Pick<Item, 'kind' | 'w' | 'd' | 'h'> & Partial<Pick<Item, 'x' | 'y' | 'elev' | 'params'>>;
};

/** Makes the custom piece for the picked model and the patch for the item (one undo step); `problem` is a sentence for the person. */
export function planSwap(i: SwapInput): Swap | { problem: string } {
  const blocked = swapProblem(i.item, i.def);
  if (blocked) return { problem: blocked };
  const curtain = isCurtainPiece(i.item, i.def);
  const lamp = curtain ? null : planLamp(i.item, i.def, i.native, i.glow);
  const fit = curtain
    ? fitCurtain(i.native, i.item)
    : (lamp?.fit ?? fitToFootprint(i.native, i.item));
  if (!fit) return { problem: 'This model has no size, so it cannot replace the piece.' };
  const lit = i.def.light;
  const piece = cleanPiece({
    kind: i.kind ?? newKind(i.name),
    name: i.name,
    ...fit,
    model: i.model,
    ...(i.thumb ? { thumb: i.thumb } : {}),
    source: i.source,
    tags: cleanText(`${i.name} ${i.def.label}`, MAX_PACK_TEXT),
    // a lamp keeps its light (a standing one at the same share of the height); other pieces with a light on the side keep it too
    ...(lamp
      ? { light: lamp.light, ...(lamp.glow ? { glow: lamp.glow } : {}) } // a lamp model is a light: role, emitter, colour and glowing materials
      : lit
        ? { light: { ...lit, y: Math.min(fit.h, (lit.y * fit.h) / i.def.h) } }
        : {}),
    ...(lamp?.wall ? { wall: true } : {}),
    ...(curtain
      ? {
          wall: true,
          cloth: { role: clothRoleOf(i.item, i.def), gather: 'auto', hangFromTop: true },
        }
      : {}),
    at: i.now ?? Date.now(),
  });
  if (!piece) return { problem: 'Could not make a piece from this model.' };
  const role = curtain ? piece.cloth?.role : undefined;
  return {
    piece,
    patch: {
      kind: piece.kind,
      w: piece.w,
      d: piece.d,
      h: piece.h,
      ...(curtain && piece.d !== i.item.d ? flushCentre(i.item, i.item.d, piece.d) : {}),
      // the server's dawn rule cannot see custom pieces, so a sun-blocking curtain says so on the item
      ...(role === 'blackout' ? { params: { ...i.item.params, curtainRole: 'blackout' } } : {}),
      ...(lamp ? lampPatch(i.item, i.def, piece, lamp) : {}),
    },
  };
}

/** One line of the model budget meter per model of My pieces that the plan uses, with how many copies stand in the plan. */
export function budgetLinesOf(
  pieces: readonly Pick<CustomPiece, 'kind' | 'name' | 'model'>[],
  items: readonly Pick<Item, 'kind'>[],
): { id: string; name: string; copies: number }[] {
  const used = new Map<string, number>();
  for (const it of items) used.set(it.kind, (used.get(it.kind) ?? 0) + 1);
  const byModel = new Map<string, { id: string; name: string; copies: number }>();
  for (const p of pieces) {
    const copies = used.get(p.kind) ?? 0;
    if (!p.model || !copies) continue;
    const line = byModel.get(p.model.id);
    if (line) line.copies += copies;
    else byModel.set(p.model.id, { id: p.model.id, name: p.name, copies });
  }
  return [...byModel.values()];
}

/** One line for the import form: what the optimiser did to the model ("12k to 4.4k triangles, textures 2048 px to 1024 px, 12 MB to 3.6 MB in memory"). */
export function optimiseSummary(before: ModelStats, after: ModelStats): string {
  const pictures = before.textureMax || after.textureMax;
  return [
    `${formatCount(before.triangles)} to ${formatCount(after.triangles)} triangles`,
    pictures ? `textures ${before.textureMax} px to ${after.textureMax} px` : '',
    `${formatBytes(before.textureBytes)} to ${formatBytes(after.textureBytes)} in memory`,
  ]
    .filter(Boolean)
    .join(', ');
}
