import type { Tier } from '@/core/lib/quality.store';
import { trianglesAt, type LodLevel } from '@/features/scene3d/domain/screen-lod.utils';
import { IMPORT_PRESETS, formatCount, modelTriangles } from './model-budget.utils';
import type { BudgetLine, ImportDetail } from './model-finder.model';

/**
 * The model budget as the scene really spends it. `planBudget` counts every placed copy at the tier's level (the worst case, stable while the camera moves);
 * this adds what the CURRENT view draws: each placed copy reports the level it is drawn at (`model-lod-driver.tsx`) and whether it is on screen at all, and the
 * meter sums them per model. Pure: the registry the reports land in is `model-drawn.store.ts`.
 */

/** What one placed copy is doing right now: the model it shows, the level it is drawn at and whether any of it is drawn (on screen, on a shown storey). */
export type DrawnCopy = { modelId: string; level: LodLevel; shown: boolean };

/** One model of the plan: what its placed copies cost at most and what the view draws of them now. */
export type ModelLine = {
  id: string;
  name: string;
  copies: number;
  /** Triangles of one copy at the tier's own level (near, or far on Eco and Light). */
  perCopy: number;
  /** Placed worst case: every copy at the tier's level. */
  total: number;
  /** Drawn in the current view. */
  drawn: number;
  drawnNear: number;
  drawnFar: number;
  /** Copies that are not drawn (off screen, too small, on a hidden storey). */
  notDrawn: number;
  /** What re-optimising this model at the Light preset would take off the placed worst case. */
  saving: number;
};

export type DrawnBudget = {
  /** Triangles the current view draws of all models together. */
  drawn: number;
  /** Placed worst case, as `planBudget` counts it. */
  total: number;
  /** Every model with a measured file, heaviest placed total first. */
  lines: ModelLine[];
  /** The few that cost the most (drawn or placed), with something to gain from optimising. */
  heaviest: ModelLine[];
  /** True when the scene has reported (a copy placed but not reported yet is counted as drawn at the tier's level). */
  live: boolean;
};

/** The most the "heaviest" list shows. */
export const HEAVIEST = 3;

/** Triangles an optimise to `preset` (by default the lowest, Tiny) would take off a model's copies. */
export function savingAt(
  stats: NonNullable<BudgetLine['stats']>,
  copies: number,
  tier: Tier,
  preset: ImportDetail = 'tiny',
): number {
  const now = modelTriangles(stats, tier);
  const limit = IMPORT_PRESETS[preset].near;
  // Eco and Light draw the far level, which a lower preset does not shrink below its own: only the near level has anything to gain
  return stats.farTriangles !== null && now === stats.farTriangles
    ? 0
    : copies * Math.max(0, now - limit);
}

/**
 * Per-model lines from the plan's placed models and what the scene reports. `reports` may be empty (the scene has not drawn yet): then every copy counts as drawn at
 * the tier's level, which is the worst case. Models whose file is not on this device have no line.
 */
export function drawnBudget(
  lines: readonly BudgetLine[],
  reports: readonly DrawnCopy[],
  tier: Tier,
): DrawnBudget {
  const by = new Map<string, DrawnCopy[]>();
  for (const r of reports) by.set(r.modelId, [...(by.get(r.modelId) ?? []), r]);
  const out: ModelLine[] = [];
  for (const l of lines) {
    if (!l.stats) continue;
    const perCopy = modelTriangles(l.stats, tier);
    const near = l.stats.triangles;
    const far = l.stats.farTriangles;
    const got = by.get(l.id) ?? [];
    // placed copies that have not reported yet are drawn at the tier's level
    const waiting = Math.max(0, l.copies - got.length);
    let drawnNear = 0;
    let drawnFar = 0;
    let drawn = 0;
    for (const c of got) {
      if (!c.shown || c.level === 'cull') continue;
      if (c.level === 'far') drawnFar++;
      else drawnNear++;
      drawn += trianglesAt(c.level, near, far);
    }
    drawn += waiting * perCopy;
    if (far !== null && perCopy === far) drawnFar += waiting;
    else drawnNear += waiting;
    out.push({
      id: l.id,
      name: l.name,
      copies: l.copies,
      perCopy,
      total: l.copies * perCopy,
      drawn,
      drawnNear,
      drawnFar,
      notDrawn: Math.max(0, l.copies - drawnNear - drawnFar),
      saving: savingAt(l.stats, l.copies, tier),
    });
  }
  out.sort((a, b) => b.total - a.total);
  return {
    drawn: out.reduce((n, l) => n + l.drawn, 0),
    total: out.reduce((n, l) => n + l.total, 0),
    lines: out,
    heaviest: out
      .filter((l) => l.saving > 0)
      .sort((a, b) => b.saving - a.saving)
      .slice(0, HEAVIEST),
    live: reports.length > 0,
  };
}

/** "ALEX 5 drawers: 18k triangles x 6 copies, drawn 2 near + 4 far = 52k". */
export function lineText(l: ModelLine): string {
  const parts = [l.drawnNear && `${l.drawnNear} near`, l.drawnFar && `${l.drawnFar} far`].filter(
    Boolean,
  );
  const drawn = parts.length
    ? `drawn ${parts.join(' + ')} = ${formatCount(l.drawn)}`
    : 'not drawn now';
  const each = `${formatCount(l.perCopy)} triangles`;
  return `${l.name}: ${each}${l.copies > 1 ? ` x ${l.copies} copies` : ''}, ${drawn}`;
}

/** "Drawn now: 120k triangles. Placed in all: 180k." */
export function drawnSummary(b: DrawnBudget): string {
  return `Drawn now: ${formatCount(b.drawn)} triangles. Placed in all: ${formatCount(b.total)}.`;
}
