import { isRecord } from '@/core/utils/guards.utils';
import { parseSkinRef, skinRef, type SkinRefType } from './model-skin.utils';
import { SKIN_LOOKS } from './model-skin-looks.utils';
import type { SkinResource } from './skin-library.service.interface';

// The texture library as one searchable list: the owner's stored Poly Haven materials, floor photos and uploads, then the procedural looks. Pure.

export type LibraryGroup = SkinRefType;

/** The order and the plain words of each group in the picker. */
export const LIBRARY_GROUPS: readonly { id: LibraryGroup; label: string }[] = [
  { id: 'mat', label: 'Poly Haven textures' },
  { id: 'photo', label: 'Floor photos' },
  { id: 'img', label: 'My pictures' },
  { id: 'look', label: 'Material looks' },
];

export type LibraryEntry = {
  /** What goes in `SkinMaterial.tex`. */
  ref: string;
  group: LibraryGroup;
  id: string;
  name: string;
  createdAt: number;
  /** A picture to show (floor photos and uploads); materials and looks draw theirs. */
  url?: string;
};

const GROUP_OF: Record<SkinResource['kind'], LibraryGroup> = {
  material: 'mat',
  'floor-photo': 'photo',
  image: 'img',
};

/** An `image` resource is a model skin only when its meta says so (the kind is shared with traced floor plans). */
export const isSkinImage = (meta: unknown): boolean => isRecord(meta) && meta.use === 'skin';

const dayOf = (t: number): string => (t > 0 ? new Date(t).toISOString().slice(0, 10) : '');

/** Every listed resource with a valid skin reference, newest first within its group, then the looks in their own order. */
export function libraryEntries(resources: readonly SkinResource[]): LibraryEntry[] {
  const owned = resources.flatMap((r): LibraryEntry[] => {
    const group = GROUP_OF[r.kind];
    const ref = skinRef(group, r.id);
    if (!parseSkinRef(ref)) return [];
    const day = group === 'mat' ? '' : dayOf(r.createdAt);
    return [
      {
        ref,
        group,
        id: r.id,
        name: r.name + (day && !r.name.includes(day) ? ` ${day}` : ''),
        createdAt: r.createdAt,
        ...(group === 'mat' ? {} : { url: r.url }),
      },
    ];
  });
  const rank = (e: LibraryEntry) => LIBRARY_GROUPS.findIndex((g) => g.id === e.group);
  owned.sort(
    (a, b) => rank(a) - rank(b) || b.createdAt - a.createdAt || a.name.localeCompare(b.name),
  );
  const looks = SKIN_LOOKS.map((l): LibraryEntry => ({
    ref: skinRef('look', l.id),
    group: 'look',
    id: l.id,
    name: l.label,
    createdAt: 0,
  }));
  return [...owned, ...looks];
}

/** The entries whose name or group contains every word of `query` (case does not matter); all of them for an empty query. */
export function filterEntries(entries: readonly LibraryEntry[], query: string): LibraryEntry[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [...entries];
  return entries.filter((e) => {
    const hay =
      `${e.name} ${LIBRARY_GROUPS.find((g) => g.id === e.group)?.label ?? ''}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

/** The entries split by group, in the picker's order, empty groups left out. */
export function groupEntries(
  entries: readonly LibraryEntry[],
): { id: LibraryGroup; label: string; entries: LibraryEntry[] }[] {
  return LIBRARY_GROUPS.map((g) => ({
    ...g,
    entries: entries.filter((e) => e.group === g.id),
  })).filter((g) => g.entries.length > 0);
}
