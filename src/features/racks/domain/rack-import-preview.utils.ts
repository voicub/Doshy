// The wizard's preview and its one plan edit. `previewImport` runs the lead's `planImport` on a scratch copy of the plan (each placement takes its rows in the scratch, so the next one
// sees them), so what is shown is exactly what `applyImport` then builds with `addManyGear`. Nothing existing is touched: new pieces only, a rack door only when it has none. Pure.
import type { Item, Plan } from '@/features/plans/domain/plan.model';
import { checkFit, firstFree, usedRows } from './rack-fit.utils';
import { gearDefOf } from './rack-geometry.utils';
import { BOTTOM_ROLES } from './rack-import-kinds.constants';
import {
  planImport,
  type FirstFree,
  type ImportCandidate,
  type Placement,
} from './rack-import.utils';
import { faceOf, kindOf, sizeOf, toImportPicks, type WizardPicks } from './rack-import-view.utils';
import { roomHint, neededU } from './rack-import-room.utils';
import { uRange } from './rack-names.utils';
import { addGear, addManyGear } from './rack-ops.utils';

/** The wizard fills a rack from the top, except heavy gear (the UPS), which takes the lowest free rows. */
const fromTopOf = (kind: string): boolean =>
  !BOTTOM_ROLES.includes(gearDefOf(kind)?.gear.role ?? '');

/** A piece deeper than the rack is left out with the same "no free space" start (the half width offer keys on it): say the other reason after it. */
function tooDeepNote(why: string, rack: Item, kind?: string): string {
  const fit = kind ? checkFit(rack, [], kind, { rack: rack.id, u: 1 }) : undefined;
  return fit && !fit.ok && fit.why === 'depth' ? `${why} It is deeper than this rack.` : why;
}

/** A device that will land in the rack: where, how tall, which kind, and what it links. */
export type PreviewLine = Placement & { name: string; range: string };
export type Skipped = { key: string; name: string; why: string };
export type Preview = { lines: PreviewLine[]; skipped: Skipped[]; hint?: string };

/** The ticked devices placed top down in `order` in the free rows of `rackId` (as the plan stands now). */
export function previewImport(
  plan: Plan,
  rackId: string,
  candidates: readonly ImportCandidate[],
  picks: WizardPicks,
  order: readonly string[],
): Preview {
  const rack = plan.items.find((i) => i.id === rackId);
  const byKey = new Map(candidates.map((c) => [c.key, c]));
  const nameOf = (key: string): string => byKey.get(key)?.name ?? key;
  if (!rack) {
    const skipped = order.map((key) => ({
      key,
      name: nameOf(key),
      why: 'This rack is not in the plan.',
    }));
    return { lines: [], skipped };
  }
  const importPicks = toImportPicks(candidates, picks);
  const next = order.flatMap((key) => {
    const c = byKey.get(key);
    const pick = picks[key];
    if (!c || !importPicks.some((p) => p.key === key)) return [];
    return [{ key, kind: kindOf(c, pick), face: faceOf(c, pick), ...sizeOf(c, pick) }];
  });

  // The closure follows the placements itself: the next device in `order` whose size and width are asked for takes the first free rows of the scratch plan.
  let scratch = plan;
  let at = 0;
  const free: FirstFree = (size, width) => {
    const i = next.findIndex((n, k) => k >= at && n.u === size && n.width === width);
    if (i < 0) return null;
    at = i + 1;
    const n = next[i];
    const spot = firstFree(rack, scratch.items, n.kind, {
      fromTop: fromTopOf(n.kind),
      face: n.face,
    });
    const done = spot ? addGear(scratch, rackId, n.kind, { ...spot, face: n.face }) : null;
    if (!spot || !done) return null;
    scratch = done.plan;
    return spot;
  };

  const out = planImport(plan, candidates, importPicks, free, order);
  const faces = new Map(next.map((n) => [n.key, n.face]));
  const room = out.skipped.filter((s) => s.why.startsWith('There is no free space')).length;
  const rows = usedRows(rack, plan.items);
  const hint = roomHint(neededU(candidates, picks, order), rows.free, rows.used, room);
  return {
    lines: out.placements.map(({ face: _guessed, ...p }): PreviewLine => {
      const face = faces.get(p.key);
      return { ...p, ...(face ? { face } : {}), name: p.label, range: uRange(p.u, p.size) };
    }),
    skipped: out.skipped.map((s) => ({
      ...s,
      why: tooDeepNote(s.why, rack, next.find((n) => n.key === s.key)?.kind),
      name: nameOf(s.key),
    })),
    ...(hint ? { hint } : {}),
  };
}

/** The plan with the previewed devices mounted, in one go (apply it with `editPlan`: one undo step). `left` counts what did not fit after all. */
export function applyImport(
  plan: Plan,
  rackId: string,
  lines: readonly PreviewLine[],
): { plan: Plan; ids: string[]; left: number } {
  const done = addManyGear(
    plan,
    rackId,
    lines.map((l) => ({
      kind: l.kind,
      face: l.face,
      fromTop: fromTopOf(l.kind),
      extra: {
        ...(l.entity ? { entity: l.entity } : {}),
        ...(l.entities.length ? { entities: l.entities } : {}),
        ...(l.services?.length ? { services: l.services } : {}),
        gear: { label: l.label },
      },
    })),
    { fromTop: true },
  );
  return { plan: done.plan, ids: done.ids, left: done.left.length };
}

/** Link a rack's door contact: only when the rack has none (an existing link is never replaced). Null when the rack is missing or already has one. */
export function setRackDoor(plan: Plan, rackId: string, entity: string): Plan | null {
  const rack = plan.items.find((i) => i.id === rackId);
  if (!rack || rack.rack?.door) return null;
  const next: Item = { ...rack, rack: { ...rack.rack, door: entity } };
  return { ...plan, items: plan.items.map((i) => (i.id === rackId ? next : i)) };
}
