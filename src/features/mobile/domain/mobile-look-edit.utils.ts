import {
  DEFAULT_LOOK_ID,
  LOOK_FIELDS,
  cleanCardLook,
  type CardLook,
  type LookPresetId,
  type LookSection,
  type LookSpec,
  type MobileLook,
} from './mobile-look.model';
import { lookPreset } from './mobile-look-presets.utils';

/**
 * How the Look studio changes a look (docs/mobile.md, "Look studio"): every function takes a look and returns a new one, so each is one undo step. A stored look is sparse
 * (the preset plus what a person changed), so a value that equals the preset's own is dropped instead of saved. Pure.
 */

const ownLook = (look: MobileLook | undefined): MobileLook => look ?? { preset: DEFAULT_LOOK_ID };

/** The look with `patch` set in one section. Fields that now equal the preset's are dropped; an emptied section disappears. */
export function setLookPart<S extends LookSection>(
  look: MobileLook | undefined,
  section: S,
  patch: Partial<LookSpec[S]>,
): MobileLook {
  const cur = ownLook(look);
  const base = lookPreset(cur.preset).spec[section] as Record<string, unknown>;
  const merged: Record<string, unknown> = { ...cur[section], ...patch };
  for (const k of Object.keys(merged)) if (merged[k] === base[k]) delete merged[k];
  const { [section]: _old, ...rest } = cur;
  return (Object.keys(merged).length ? { ...rest, [section]: merged } : rest) as MobileLook;
}

/** The look of another preset, with none of the old overrides (the uploaded photo stays: it is a file, not a setting). */
export const withPreset = (look: MobileLook | undefined, id: LookPresetId): MobileLook => ({
  preset: id,
  ...(look?.photo ? { photo: look.photo } : {}),
});

/** One section back to what the preset says. */
export function resetLookPart(look: MobileLook | undefined, section: LookSection): MobileLook {
  const { [section]: _old, ...rest } = ownLook(look);
  return rest as MobileLook;
}

/** How many settings differ from the preset: 0 = the preset exactly. */
export function overrideCount(look: MobileLook | undefined): number {
  let n = 0;
  for (const section of Object.keys(LOOK_FIELDS) as LookSection[])
    n += Object.keys(look?.[section] ?? {}).length;
  return n;
}

/** A card's own look with `patch` applied (undefined values remove a key); undefined when nothing is left, so the saved card carries no empty override. */
export function setCardLook(
  cur: CardLook | undefined,
  patch: Partial<Record<keyof CardLook, unknown>>,
): CardLook | undefined {
  const next: Record<string, unknown> = { ...cur };
  for (const [k, v] of Object.entries(patch))
    if (v === undefined) delete next[k];
    else next[k] = v;
  return cleanCardLook(next);
}

/** Every card with `look` as its own look (or none when `look` is undefined): "use this look on all cards of this tab". */
export const applyCardLook = <T extends { look?: CardLook }>(
  cards: readonly T[],
  look: CardLook | undefined,
): T[] =>
  cards.map((c) => {
    const { look: _old, ...rest } = c;
    return (look ? { ...rest, look } : rest) as T;
  });
