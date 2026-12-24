import type { Plan } from '@/features/plans/domain/plan.model';
import { isRecord } from '@/core/utils/guards.utils';

/**
 * How the owner recoloured one placed copy of an imported model (`Item.tint`). Both parts are optional, colours are `#rrggbb`.
 * - `all`: one colour for the whole model.
 * - `materials`: one colour per material, keyed by the material key of `materialKeys` (src/features/models/domain/model-tint-apply.utils.ts: the
 *   material's name in the optimised file, or "Material 3" when it has none; a repeated name gets " 2", " 3"). A colour for one material beats `all`.
 * A key that no material of the model has any more (the model was swapped, or re-imported with other names) is kept in the plan and simply not drawn.
 */
export type ItemTint = { all?: string; materials?: Record<string, string> };

export const MAX_TINT_MATERIALS = 32;
export const MAX_TINT_KEY = 64;

const HEX6 = /^#[0-9a-f]{6}$/;
const HEX3 = /^#[0-9a-f]{3}$/;
const CONTROL = /[\u0000-\u001f\u007f]/;

/** `#rrggbb` in lower case for `#rgb` or `#rrggbb` in any case, else undefined. */
export function cleanHex(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const s = raw.trim().toLowerCase();
  if (HEX6.test(s)) return s;
  return HEX3.test(s) ? `#${[...s.slice(1)].map((c) => c + c).join('')}` : undefined;
}

/** A tint made valid: bad colours, empty or over long keys and anything past 32 materials are dropped; undefined when nothing is left. */
export function cleanTint(raw: unknown): ItemTint | undefined {
  if (!isRecord(raw)) return undefined;
  const all = cleanHex(raw.all);
  const entries = isRecord(raw.materials)
    ? Object.entries(raw.materials).flatMap(([key, v]) => {
        const hex = cleanHex(v);
        return hex &&
          key.length > 0 &&
          key.length <= MAX_TINT_KEY &&
          key !== '__proto__' &&
          !CONTROL.test(key)
          ? [[key, hex] as const]
          : [];
      })
    : [];
  const materials = entries.length
    ? Object.fromEntries(entries.slice(0, MAX_TINT_MATERIALS))
    : undefined;
  return all || materials
    ? { ...(all ? { all } : {}), ...(materials ? { materials } : {}) }
    : undefined;
}

/** The colour a material of key `key` is painted, or undefined when it keeps its own: its own colour first, then the whole model's. */
export function tintFor(tint: ItemTint | undefined, key: string): string | undefined {
  if (!tint) return undefined;
  const own =
    tint.materials && Object.hasOwn(tint.materials, key) ? tint.materials[key] : undefined;
  return cleanHex(own) ?? cleanHex(tint.all);
}

/** The tint with the whole-model colour set (`null` clears it). Undefined when nothing is left. */
export function withTintAll(tint: ItemTint | undefined, hex: string | null): ItemTint | undefined {
  const { all: _gone, ...rest } = tint ?? {};
  return cleanTint(hex ? { ...rest, all: hex } : rest);
}

/** The tint with one material's colour set (`null` clears it). Undefined when nothing is left. */
export function withTintMaterial(
  tint: ItemTint | undefined,
  key: string,
  hex: string | null,
): ItemTint | undefined {
  const rest = Object.entries(tint?.materials ?? {}).filter(([k]) => k !== key);
  const materials = Object.fromEntries(hex ? [...rest, [key, hex]] : rest);
  return cleanTint({ ...tint, materials });
}

/** The plan with every item's `tint` made valid. The same object when nothing needs fixing (nearly always). */
export function withItemTints(plan: Plan): Plan {
  if (!plan.items.some((i) => i.tint !== undefined)) return plan;
  let changed = false;
  const items = plan.items.map((i) => {
    if (i.tint === undefined) return i;
    const tint = cleanTint(i.tint);
    if (JSON.stringify(tint) === JSON.stringify(i.tint)) return i;
    changed = true;
    const { tint: _bad, ...rest } = i;
    return tint ? { ...rest, tint } : rest;
  });
  return changed ? { ...plan, items } : plan;
}
