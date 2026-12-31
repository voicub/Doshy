import { cleanName, cleanPiece, MAX_NAME, newKind, type CustomPiece } from './custom-catalog.utils';
import { Mesh, SkinnedMesh, type Object3D } from 'three';
import type { Item } from '@/features/plans/domain/plan.model';
import type { ItemTint } from '@/features/models/domain/model-tint.utils';
import type { ItemSkin } from '@/features/models/domain/model-skin.utils';
import type { ItemSurface } from '@/features/models/domain/model-surface.utils';
import type { PartsDetection } from '@/features/models/domain/model-parts.model';

type Vec = { x: number; y: number; z: number };

const MM = 1000;
const PART_SUFFIX = /\s*\(part(?: \d+)?\)$/i;

/**
 * The name of a piece made from parts of `base`: "Cube (part)", or "Cube (part 2)" for the `index`th (from 0) of several. Never past the name limit:
 * a long name loses its own end, the suffix stays. Splitting a part again does not stack suffixes.
 */
export function partPieceName(base: string, count: number, index = 0): string {
  const suffix = count > 1 ? `(part ${index + 1})` : '(part)';
  const own = cleanName(base).replace(PART_SUFFIX, '') || 'My piece';
  const room = MAX_NAME - suffix.length - 1;
  return cleanName(`${own.slice(0, room).trim()} ${suffix}`);
}

/** Whole millimetres: pieces are stored at this precision. */
const mm = (v: number) => Math.round(v * MM) / MM;
const usable = (v: number) => Number.isFinite(v) && v > 0;

/** How much the owner scaled a model piece along each axis: its size over the model's own size (1 where either is unusable). */
export function pieceScale(piece: Pick<CustomPiece, 'w' | 'd' | 'h'>, native: Vec): Vec {
  const k = (size: number, own: number) => (usable(size) && usable(own) ? size / own : 1);
  return { x: k(piece.w, native.x), y: k(piece.h, native.y), z: k(piece.d, native.z) };
}

export type PartPieceInput = {
  /** The piece the parts came from: its source (credits), tags and pack are kept, its size gives the scale. */
  source: CustomPiece;
  name: string;
  /** The new model's own size (what `parseModel` measured), in metres. */
  nativeSize: Vec;
  /** The source model's own size: the piece's size over this is the scale the owner gave it (a model stored 1:1 stays 1:1). */
  templateSize: Vec;
  model: NonNullable<CustomPiece['model']>;
  thumb?: string;
  kind?: string;
  now?: number;
};

/**
 * The piece for a model made of some parts of another piece's model: a plain standing piece (no light, glow, cloth or wall of the source) that keeps
 * the source's credits (`source`, `tags`, and `pack` when it has one: it ties credits and share packs). Its size is the parts' own size times the
 * source piece's scale per axis, so the cubes keep the size they had. null when the size is unusable.
 */
export function planPartPiece(i: PartPieceInput): CustomPiece | null {
  const { x: sx, y: sy, z: sz } = pieceScale(i.source, i.templateSize);
  const { x, y, z } = i.nativeSize;
  if (![x, y, z].every(usable)) return null;
  return cleanPiece({
    kind: i.kind ?? newKind(i.name),
    name: i.name,
    w: mm(x * sx),
    d: mm(z * sz),
    h: mm(y * sy),
    model: i.model,
    ...(i.thumb ? { thumb: i.thumb } : {}),
    ...(i.source.source ? { source: i.source.source } : {}),
    ...(i.source.tags ? { tags: i.source.tags } : {}),
    ...(i.source.pack ? { pack: i.source.pack } : {}),
    at: i.now ?? Date.now(),
  });
}

/** The keys of `oldKeys` that `newKeys` still has. */
export function keysSurvive(
  oldKeys: readonly string[],
  newKeys: ReadonlySet<string> | readonly string[],
): string[] {
  const has = new Set(newKeys);
  return oldKeys.filter((k) => has.has(k));
}

/** What the new model still has: the material keys (`materialKeys`) that tints and skins may refer to. */
export type KeptKeys = { tint: ReadonlySet<string>; skin: ReadonlySet<string> };

export type ReplacePatch = Pick<Item, 'kind' | 'w' | 'd' | 'h'> & {
  tint?: ItemTint;
  skin?: ItemSkin;
  surface?: ItemSurface;
};

const only = <T>(
  record: Record<string, T> | undefined,
  keep: ReadonlySet<string>,
): Record<string, T> | undefined => {
  if (!record) return undefined;
  const keys = keysSurvive(Object.keys(record), keep);
  return keys.length ? Object.fromEntries(keys.map((k) => [k, record[k]])) : undefined;
};

/**
 * The change that turns a placed piece into the new one: only the kind and the size (and the tint and skin, cut down to the materials the new model still
 * has: the whole-model colour stays). Position, turn, level, height, link, params, group and lock are not in the patch, so they stay, and one
 * `patch` call is one undo step. `tint` / `skin` are only written when the item had them (then `undefined` removes what no longer fits).
 */
export function replacePatch(
  item: Pick<Item, 'tint' | 'skin' | 'surface'>,
  piece: Pick<CustomPiece, 'kind' | 'w' | 'd' | 'h'>,
  kept: KeptKeys,
): ReplacePatch {
  const patch: ReplacePatch = { kind: piece.kind, w: piece.w, d: piece.d, h: piece.h };
  if (item.tint) {
    const materials = only(item.tint.materials, kept.tint);
    const tint: ItemTint = {
      ...(item.tint.all ? { all: item.tint.all } : {}),
      ...(materials ? { materials } : {}),
    };
    patch.tint = tint.all || tint.materials ? tint : undefined;
  }
  if (item.skin) {
    const materials = only(item.skin.materials, kept.skin);
    patch.skin = materials ? { materials } : undefined;
  }
  if (item.surface) {
    const { materials: own, ...all } = item.surface;
    const materials = only(own, kept.tint);
    const surface: ItemSurface = { ...all, ...(materials ? { materials } : {}) };
    patch.surface =
      surface.rough !== undefined || surface.metal !== undefined || materials ? surface : undefined;
  }
  return patch;
}

/** "1 of 6 parts, 4,100 triangles" for the chosen parts. */
export function splitSummary(total: number, chosen: number, triangles: number): string {
  return `${chosen} of ${total} part${total === 1 ? '' : 's'}, ${triangles.toLocaleString('en-US')} triangle${triangles === 1 ? '' : 's'}`;
}

/**
 * Plain-words limits of splitting this model, for the dialog: a rigged model is cut as the file stands (no movement), and colours painted into the shapes
 * (vertex colours, no picture) can only stay as they are. Empty for an ordinary textured model.
 */
export function splitLimits(root: Object3D): string[] {
  let rigged = false;
  let painted = false;
  root.traverse((o) => {
    if (o instanceof SkinnedMesh) rigged = true;
    if (o instanceof Mesh && o.geometry.getAttribute('color')) painted = true;
  });
  return [
    ...(rigged
      ? [
          'This model is rigged (it has a skeleton). Parts are cut as the file stands, without any movement.',
        ]
      : []),
    ...(painted
      ? [
          'This model is coloured inside its shapes rather than with pictures, so the parts can only keep those colours as they are.',
        ]
      : []),
  ];
}

/** The most triangles a model may have for the import form to look for parts by itself; bigger ones can still be split from My pieces. */
export const OFFER_MAX_TRIANGLES = 200_000;

/** Triangles of every mesh under `root` (a cheap walk: no geometry is read beyond its counts). */
export function countTriangles(root: Object3D): number {
  let n = 0;
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const g = o.geometry;
    n += Math.floor((g.index?.count ?? g.getAttribute('position')?.count ?? 0) / 3);
  });
  return n;
}

/** Whether two detections of the same model found the same parts (same method, same ids and triangle counts): the ids of one can then be used on the other. */
export function sameParts(a: PartsDetection, b: PartsDetection): boolean {
  return (
    a.source === b.source &&
    a.parts.length === b.parts.length &&
    a.parts.every((p, i) => p.id === b.parts[i].id && p.triangles === b.parts[i].triangles)
  );
}
