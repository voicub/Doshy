import type { Plan } from '@/features/plans/domain/plan.model';
import { isRecord } from '@/core/utils/guards.utils';
import { MAX_TINT_KEY, MAX_TINT_MATERIALS } from './model-tint.utils';

/**
 * How glossy and how metallic the owner made a placed piece (`Item.surface`), the "Surface" sliders next to Colours. Both optional, 0..1 in steps of 0.05
 * (a bounded set of values keeps the shared material cache small).
 * - catalog pieces: `rough` and `metal` replace the finish of the parts that take the piece's colour (`Part.m`, the main material).
 * - imported models: `rough` and `metal` apply to every material, `materials[key]` (the key of `materialKeys`, src/features/models/domain/model-tint-apply.utils.ts) beats them
 *   per field. The value is the material's roughness / metalness factor: a model that has a metallic-roughness picture multiplies it, so 1 keeps the picture as it is.
 */
export type SurfaceTweak = { rough?: number; metal?: number };
export type ItemSurface = SurfaceTweak & { materials?: Record<string, SurfaceTweak> };

const STEPS = 20; // 0.05 steps
const CONTROL = /[\u0000-\u001f\u007f]/;

/** A slider value made valid: finite, clamped to 0..1, rounded to a step of 0.05; undefined for anything else. */
export function cleanLevel(raw: unknown): number | undefined {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return undefined;
  return Math.round(Math.min(1, Math.max(0, raw)) * STEPS) / STEPS;
}

function cleanTweak(raw: unknown): SurfaceTweak | undefined {
  if (!isRecord(raw)) return undefined;
  const rough = cleanLevel(raw.rough);
  const metal = cleanLevel(raw.metal);
  return rough === undefined && metal === undefined
    ? undefined
    : { ...(rough !== undefined ? { rough } : {}), ...(metal !== undefined ? { metal } : {}) };
}

/** A surface made valid: bad numbers, empty or over long keys and anything past 32 materials are dropped; undefined when nothing is left. */
export function cleanSurface(raw: unknown): ItemSurface | undefined {
  if (!isRecord(raw)) return undefined;
  const all = cleanTweak(raw);
  const entries = isRecord(raw.materials)
    ? Object.entries(raw.materials).flatMap(([key, v]) => {
        const t = cleanTweak(v);
        return t &&
          key.length > 0 &&
          key.length <= MAX_TINT_KEY &&
          key !== '__proto__' &&
          !CONTROL.test(key)
          ? [[key, t] as const]
          : [];
      })
    : [];
  const materials = entries.length
    ? Object.fromEntries(entries.slice(0, MAX_TINT_MATERIALS))
    : undefined;
  return all || materials ? { ...all, ...(materials ? { materials } : {}) } : undefined;
}

/** What one material of key `key` is tweaked to: its own value first, then the whole piece's, per field. Undefined when the owner changed neither. */
export function surfaceFor(
  surface: ItemSurface | undefined,
  key: string,
): SurfaceTweak | undefined {
  if (!surface) return undefined;
  const own =
    surface.materials && Object.hasOwn(surface.materials, key) ? surface.materials[key] : undefined;
  const rough = cleanLevel(own?.rough) ?? cleanLevel(surface.rough);
  const metal = cleanLevel(own?.metal) ?? cleanLevel(surface.metal);
  return rough === undefined && metal === undefined
    ? undefined
    : { ...(rough !== undefined ? { rough } : {}), ...(metal !== undefined ? { metal } : {}) };
}

/** The surface with the whole piece's tweak changed (a field set to `null` is cleared). Undefined when nothing is left. */
export function withSurfaceAll(
  surface: ItemSurface | undefined,
  patch: { rough?: number | null; metal?: number | null },
): ItemSurface | undefined {
  return cleanSurface(merge(surface, patch));
}

/** The surface with one material's tweak changed (a field set to `null` is cleared). Undefined when nothing is left. */
export function withSurfaceMaterial(
  surface: ItemSurface | undefined,
  key: string,
  patch: { rough?: number | null; metal?: number | null },
): ItemSurface | undefined {
  const own = merge(surface?.materials?.[key], patch);
  const rest = Object.entries(surface?.materials ?? {}).filter(([k]) => k !== key);
  return cleanSurface({ ...surface, materials: Object.fromEntries([...rest, [key, own]]) });
}

function merge(
  base: SurfaceTweak | undefined,
  patch: { rough?: number | null; metal?: number | null },
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...base };
  for (const f of ['rough', 'metal'] as const) {
    if (patch[f] === undefined) continue;
    if (patch[f] === null) delete out[f];
    else out[f] = patch[f];
  }
  return out;
}

/** The plan with every item's `surface` made valid. The same object when nothing needs fixing (nearly always). */
export function withItemSurfaces(plan: Plan): Plan {
  if (!plan.items.some((i) => i.surface !== undefined)) return plan;
  let changed = false;
  const items = plan.items.map((i) => {
    if (i.surface === undefined) return i;
    const surface = cleanSurface(i.surface);
    if (JSON.stringify(surface) === JSON.stringify(i.surface)) return i;
    changed = true;
    const { surface: _bad, ...rest } = i;
    return surface ? { ...rest, surface } : rest;
  });
  return changed ? { ...plan, items } : plan;
}
