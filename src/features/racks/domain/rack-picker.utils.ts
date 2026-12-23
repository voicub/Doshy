// What the equipment picker lists: every equipment kind of the catalog, found by words, grouped by what it is, each marked with whether it fits the gap that was clicked
// (or anywhere in the rack) and, when it does not, why in a sentence. Pure.
import { CATALOG, type Def } from '@/features/catalog/domain/catalog.utils';
import { searchKinds } from '@/features/catalog/domain/catalog-search.utils';
import type { Item } from '@/features/plans/domain/plan.model';
import { checkFit, firstFree, type Face, type Gap } from './rack-fit.utils';
import { fitSentence } from './rack-ops.utils';
import type { GearRole, GearSpec, Mount } from './rack.model';

export type PickerRow = {
  kind: string;
  def: Def & { gear: GearSpec };
  fits: boolean;
  /** Where it goes when it fits (the lowest free place of the gap, or the first free one). */
  at?: Pick<Mount, 'u' | 'slot'>;
  /** Why it does not fit. */
  why?: string;
};
export type PickerGroup = { role: GearRole; label: string; rows: PickerRow[] };

/** Groups in the order people fill a rack, and the words they carry. */
export const ROLE_GROUPS: readonly { role: GearRole; label: string }[] = [
  { role: 'router', label: 'Routers and gateways' },
  { role: 'switch', label: 'Switches' },
  { role: 'ap', label: 'Access points' },
  { role: 'server', label: 'Servers' },
  { role: 'nas', label: 'Storage' },
  { role: 'pi', label: 'Single board computers' },
  { role: 'kvm', label: 'KVM' },
  { role: 'patch', label: 'Patch panels' },
  { role: 'fiber', label: 'Fiber' },
  { role: 'ups', label: 'UPS' },
  { role: 'pdu', label: 'Power strips' },
  { role: 'shelf', label: 'Shelves' },
  { role: 'cable', label: 'Cable management' },
  { role: 'fan', label: 'Fans' },
  { role: 'blank', label: 'Blanks' },
  { role: 'unknown', label: 'Other' },
];

const gearKinds = (): string[] => Object.keys(CATALOG).filter((k) => CATALOG[k].gear);

/** Places inside a gap where a kind could start: each row it fits in, and for half pieces each free half. */
function placesIn(gap: Gap, g: GearSpec): Pick<Mount, 'u' | 'slot'>[] {
  const out: Pick<Mount, 'u' | 'slot'>[] = [];
  for (let u = gap.u; u + g.u - 1 < gap.u + gap.n; u++) {
    if (g.width !== 'half') out.push({ u });
    else {
      if (gap.mask & 1) out.push({ u, slot: 0 });
      if (gap.mask & 2) out.push({ u, slot: 1 });
    }
  }
  return out;
}

/** Judge one kind against a gap (or the whole face when `gap` is null). */
export function judge(
  rack: Item,
  items: readonly Item[],
  kind: string,
  face: Face,
  gap: Gap | null,
): Pick<PickerRow, 'fits' | 'at' | 'why'> {
  const g = CATALOG[kind]?.gear;
  if (!g) return { fits: false, why: 'That cannot be mounted.' };
  if (!gap || g.u === 0) {
    const at = firstFree(rack, items, kind, { face });
    if (at) return { fits: true, at };
    const basic = checkFit(rack, items, kind, { rack: rack.id, u: g.u === 0 ? 0 : 1, face });
    const sentence = fitSentence(basic);
    return {
      fits: false,
      why:
        !basic.ok && (basic.why === 'width' || basic.why === 'depth')
          ? sentence
          : 'There is no free room for it.',
    };
  }
  if (g.u > gap.n) return { fits: false, why: `Needs ${g.u}U, this gap is ${gap.n}U.` };
  const places = placesIn(gap, g);
  for (const at of places)
    if (checkFit(rack, items, kind, { rack: rack.id, face, ...at }).ok) return { fits: true, at };
  const first = places[0];
  const r = checkFit(rack, items, kind, { rack: rack.id, face, ...(first ?? { u: gap.u }) });
  return { fits: false, why: fitSentence(r) || 'It does not fit here.' };
}

/**
 * The picker's list. `fitsOnly` hides what does not fit; otherwise those rows stay and carry `why`. The query goes through the catalog search (words, synonyms, tags).
 * Within a group the order is the search order, so better matches come first; groups without rows are left out.
 */
export function pickerGroups(
  rack: Item,
  items: readonly Item[],
  opts: { face: Face; gap?: Gap | null; query?: string; fitsOnly?: boolean },
): { groups: PickerGroup[]; total: number; hidden: number } {
  const found = searchKinds(CATALOG, gearKinds(), opts.query ?? '');
  const byRole = new Map<GearRole, PickerRow[]>();
  let hidden = 0;
  for (const kind of found) {
    const def = CATALOG[kind] as Def & { gear: GearSpec };
    if (opts.gap && opts.fitsOnly && def.gear.u === 0) {
      hidden++; // a vertical strip takes no rows: it is not what a gap is for
      continue;
    }
    const verdict = judge(rack, items, kind, opts.face, opts.gap ?? null);
    if (opts.fitsOnly && !verdict.fits) {
      hidden++;
      continue;
    }
    const row: PickerRow = { kind, def, ...verdict };
    byRole.set(def.gear.role, [...(byRole.get(def.gear.role) ?? []), row]);
  }
  const groups = ROLE_GROUPS.flatMap(({ role, label }) => {
    const rows = byRole.get(role);
    return rows?.length ? [{ role, label, rows }] : [];
  });
  return { groups, total: found.length - hidden, hidden };
}
