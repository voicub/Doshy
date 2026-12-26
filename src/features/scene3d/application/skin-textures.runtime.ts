import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RGBAFormat,
  RepeatWrapping,
  SRGBColorSpace,
  Texture,
  UnsignedByteType,
} from 'three';
import { isRecord } from '@/core/utils/guards.utils';
import { getInjection } from '@/core/di/container';
import { fetchResourceFile } from '@/core/services/db/db-resources.utils';
import { knobsOf, type Tier } from '@/core/lib/quality.store';
import { disposeLater } from '@/core/utils/dispose-later.utils';
import '@/features/floor-photo/domain/floor-photo.module';
import { FLOOR_PHOTO_TYPES } from '@/features/floor-photo/domain/floor-photo.types';
import type { IFloorPhotoImageService } from '@/features/floor-photo/domain/floor-photo-image.service.interface';
import { TIER_MODEL_BUDGET, textureTarget } from '@/features/models/domain/model-budget.utils';
import type { SkinTextures } from '@/features/models/domain/model-skin-apply.utils';
import { SKIN_IMAGE, parseSkinRef, type SkinRef } from '@/features/models/domain/model-skin.utils';
import { lookOf } from '@/features/models/domain/model-skin-looks.utils';
import { pbrTexture } from '@/features/scene3d/domain/pbr.utils';
import { acquireMaterial } from './material-textures.runtime';

// The pictures of the skins (src/features/models/domain/model-skin.utils.ts) of placed model copies, one set per reference and tier size, shared by every copy that wears it.
// Like src/features/scene3d/application/material-textures.runtime.ts it is lazy and asynchronous: `onReady` is called when the pictures are there (at once when they already are),
// a failed picture is never reported (the copy keeps its own maps) and is tried again by the next one to ask. Sets are counted: the last user to leave frees them (a moment
// later, the copy may draw one more frame). Copies do not draw these textures: each makes its own `Texture.clone()` of them (src/features/models/domain/model-skin-apply.utils.ts).

/** What a tier draws: `px` is the model picture cap (`TIER_MODEL_BUDGET`), `look` the procedural tile size (`knobs.textureSize`, shared with floors and walls), the rest as docs/polyhaven.md "Cost per tier". */
export type SkinPlan = { px: number; look: number; rough: boolean; normal: boolean };

export const skinPlan = (tier: Tier): SkinPlan => {
  const k = knobsOf(tier);
  return {
    px: TIER_MODEL_BUDGET[tier].texturePx,
    look: k.textureSize,
    rough: k.textures >= 1,
    normal: k.textures >= 2,
  };
};

/** Library pictures (Poly Haven, floor photos) are never drawn above this: they tile, so detail beyond it only costs memory. */
export const SKIN_TILE_MAX_PX = 1024;

/** The side the colour picture of `ref` is drawn at in `plan` (uploads: up to what a model picture may be, longest side). */
export function skinSize(ref: SkinRef, plan: SkinPlan): number {
  if (ref.type === 'img') return Math.min(plan.px, SKIN_IMAGE.maxPx);
  if (ref.type === 'look') return plan.look;
  return Math.min(plan.px, SKIN_TILE_MAX_PX);
}

/** The address of one loaded set: the same reference at another size (or with other pictures a tier adds) is another set. */
export const skinKey = (ref: SkinRef, plan: SkinPlan): string =>
  `${ref.type}:${ref.id}|${skinSize(ref, plan)}${ref.type === 'mat' ? `|${plan.rough ? 1 : 0}${plan.normal ? 1 : 0}` : ''}`;

/** Pictures as a loader made them, with what to do when the last copy leaves (dispose textures, close bitmaps, give a shared set back). */
export type SkinLoaded = SkinTextures & { free: () => void };

/** Loads the pictures of `ref`; null when it cannot (missing, undecodable). `signal` aborts when everybody left: stop and free what was made. */
export type SkinLoader = (
  ref: SkinRef,
  plan: SkinPlan,
  signal: AbortSignal,
) => Promise<SkinLoaded | null>;

type Entry = {
  refs: number;
  set: SkinTextures | null;
  free: (() => void) | null;
  listeners: Set<(t: SkinTextures) => void>;
  ctl: AbortController;
  fails: Set<() => void>;
};

export type AcquireSkin = (
  ref: SkinRef,
  plan: SkinPlan,
  onReady: (t: SkinTextures) => void,
  /** Called once when the pictures cannot be loaded (missing, undecodable). Never after `onReady`. */
  onFail?: () => void,
) => () => void;

/**
 * A reference counted registry over `load`. `retire` frees a set after the last user left (default: a few seconds later, `disposeLater`; tests pass an immediate one).
 * `warn` is told once per failed key (default `console.warn`).
 */
export function createSkinRegistry(
  load: SkinLoader,
  retire: (free: () => void) => void = (free) => disposeLater([{ dispose: free }]),
  warn: (message: string) => void = (m) => console.warn(m),
): AcquireSkin {
  const cache = new Map<string, Entry>();
  return (ref, plan, onReady, onFail) => {
    const key = skinKey(ref, plan);
    let entry = cache.get(key);
    if (!entry) {
      const fresh: Entry = {
        refs: 0,
        set: null,
        free: null,
        listeners: new Set(),
        ctl: new AbortController(),
        fails: new Set(),
      };
      entry = fresh;
      cache.set(key, fresh);
      const fail = () => {
        warn(`Skin picture ${key} could not be loaded: the model keeps its own.`);
        if (cache.get(key) === fresh) cache.delete(key); // a failure is not remembered: the next copy to ask tries again
        for (const f of fresh.fails) f();
        fresh.fails.clear();
      };
      load(ref, plan, fresh.ctl.signal)
        .then((loaded) => {
          if (!loaded) return fail();
          if (fresh.ctl.signal.aborted) return loaded.free(); // everyone left while it was being made
          const { free, ...set } = loaded;
          fresh.set = set;
          fresh.free = free;
          for (const l of fresh.listeners) l(set);
          fresh.listeners.clear();
        })
        .catch(fail);
    }
    entry.refs++;
    if (entry.set) onReady(entry.set);
    else entry.listeners.add(onReady);
    if (onFail && !entry.set) entry.fails.add(onFail);
    const held = entry;
    let given = false;
    return () => {
      if (given) return;
      given = true;
      held.listeners.delete(onReady);
      if (onFail) held.fails.delete(onFail);
      if (--held.refs > 0) return;
      held.ctl.abort();
      if (cache.get(key) === held) cache.delete(key);
      if (held.free) retire(held.free);
    };
  };
}

const ANISOTROPY = 8;

/** The settings every skin picture gets: tiling, mipmaps, a sharp angle, sRGB for colour. Equal everywhere, so a copy's clones share one GL texture. */
function settle<T extends Texture>(t: T, colour: boolean): T {
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = ANISOTROPY;
  if (colour) t.colorSpace = SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

const bitmapOptions = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' } as const;

/** An uploaded picture: decoded off the main thread, drawn down to the tier's cap (never up), top row at v = 1 (`flipY`). Shares nothing with the model. */
const loadUpload: SkinLoader = async (ref, plan, signal) => {
  if (typeof createImageBitmap === 'undefined') return null;
  const file = await fetchResourceFile(ref.id);
  if (!file || signal.aborted) return null;
  const size = skinSize(ref, plan);
  let bitmap = await createImageBitmap(new Blob([file.buf], { type: file.mime }), {
    ...bitmapOptions,
    imageOrientation: 'flipY',
  });
  try {
    if (Math.max(bitmap.width, bitmap.height) > size) {
      const [width, height] = textureTarget(bitmap.width, bitmap.height, size);
      const small = await createImageBitmap(bitmap, {
        ...bitmapOptions,
        resizeWidth: width,
        resizeHeight: height,
        resizeQuality: 'high',
      });
      bitmap.close();
      bitmap = small;
    }
  } catch (e) {
    bitmap.close();
    throw e;
  }
  const texture = settle(new Texture(bitmap), true);
  const picture = bitmap;
  const free = () => {
    texture.dispose();
    picture.close();
  };
  if (signal.aborted) {
    free();
    return null;
  }
  return { map: texture, free };
};

/** A stored Poly Haven material through the shared material registry (it counts and frees them); the roughness and normal pictures only where the tier draws them. */
const loadMaterial: SkinLoader = (ref, plan, signal) =>
  new Promise((resolve) => {
    let release = () => {};
    let ready = false;
    release = acquireMaterial(ref.id, skinSize(ref, plan), plan.normal, (m) => {
      ready = true;
      resolve({
        map: m.map,
        ...(plan.rough && m.roughnessMap ? { roughnessMap: m.roughnessMap } : {}),
        ...(plan.normal && m.normalMap ? { normalMap: m.normalMap } : {}),
        free: () => release(),
      });
    });
    signal.addEventListener('abort', () => {
      if (ready) return; // the registry frees a finished set itself, a moment later
      release();
      resolve(null);
    });
  });

/** A floor photo: its stored picture drawn at the size, flipped so its top row is at v = 1 like every skin picture. Colour only (no normal map, no estimated roughness). */
const loadPhoto: SkinLoader = async (ref, plan, signal) => {
  const images = getInjection<IFloorPhotoImageService>(FLOOR_PHOTO_TYPES.ImageService);
  const px = await images.texturePixels(ref.id, skinSize(ref, plan));
  if (!px || signal.aborted) return null;
  const stride = px.w * 4;
  const rows = new Uint8Array(px.data.length);
  for (let y = 0; y < px.h; y++)
    rows.set(px.data.subarray((px.h - 1 - y) * stride, (px.h - y) * stride), y * stride);
  const texture = settle(new DataTexture(rows, px.w, px.h, RGBAFormat, UnsignedByteType), true);
  return { map: texture, free: () => texture.dispose() };
};

const LOOK_POLL_MS = 40;
const LOOK_GIVE_UP_MS = 30_000;
const PLACEHOLDER_PX = 2; // pbrTexture hands out a 2 x 2 stand-in until its tile is drawn (time sliced)

/** A procedural look: the greyscale colour tile of `pbrTexture`, taken over once it is drawn (its own texture, so the floors' cache can purge independently). */
const loadLook: SkinLoader = async (ref, plan, signal) => {
  const look = lookOf(ref.id);
  if (!look) return null;
  const { map } = pbrTexture(look.kind, skinSize(ref, plan));
  for (let waited = 0; ; waited += LOOK_POLL_MS) {
    const img: unknown = map.image;
    if (
      isRecord(img) &&
      img.data instanceof Uint8Array &&
      typeof img.width === 'number' &&
      typeof img.height === 'number' &&
      img.width > PLACEHOLDER_PX
    ) {
      const texture = settle(
        new DataTexture(img.data, img.width, img.height, RGBAFormat, UnsignedByteType),
        false,
      );
      return { map: texture, free: () => texture.dispose() };
    }
    if (signal.aborted || waited > LOOK_GIVE_UP_MS) return null;
    await new Promise<void>((r) => setTimeout(r, LOOK_POLL_MS));
  }
};

const browserLoader: SkinLoader = (ref, plan, signal) => {
  if (ref.type === 'img') return loadUpload(ref, plan, signal);
  if (ref.type === 'mat') return loadMaterial(ref, plan, signal);
  if (ref.type === 'photo') return loadPhoto(ref, plan, signal);
  return loadLook(ref, plan, signal);
};

const browserRegistry = createSkinRegistry(browserLoader);

/**
 * Asks for the pictures of skin reference `tex` (`img:...`, `mat:...`, `photo:...`, `look:...`) at the size `plan` (`skinPlan(tier)`) draws. `onReady` is called with them when they are
 * there (at once when they already are), at most once. The returned function gives them back: the last one to do so frees them. A reference that is not valid, or whose picture cannot be
 * loaded, never calls `onReady`; it calls `onFail` (once, when given) instead.
 */
export function acquireSkin(
  tex: string,
  plan: SkinPlan,
  onReady: (t: SkinTextures) => void,
  onFail?: () => void,
): () => void {
  const ref = parseSkinRef(tex);
  if (ref) return browserRegistry(ref, plan, onReady, onFail);
  onFail?.();
  return () => {};
}
