// The Wi-Fi picture of a plan, computed once per plan object, band and cell budget and shared by the 3D wash and the panel (a plan edit makes a new object, so the cache never goes stale).
// Reads nothing from the page: the caller passes the plan and the cell budget (from the graphics tier).
import type { Plan } from '@/features/plans/domain/plan.model';
import { levelsOf } from '@/features/plans/domain/levels.utils';
import type { WifiBand } from '@/features/utilities-layers/domain/infra.model';
import { surveyOf } from '@/features/utilities-layers/domain/network.utils';
import {
  coverageReport,
  wifiGrid,
  type Grid,
  type RoomCoverage,
} from '@/features/utilities-layers/domain/wifi-grid.utils';
import { fitBand, type Fit } from '@/features/utilities-layers/domain/wifi-survey.utils';
import {
  accessPoints,
  makeCtx,
  type Ap,
} from '@/features/utilities-layers/domain/wifi-model.utils';

export type WifiView = {
  aps: Ap[];
  fit: Fit;
  grids: Map<string, Grid>;
  /** Per level: the rooms of that level, worst first. */
  report: { level: string; levelName: string; rooms: RoomCoverage[] }[];
};

const cache = new WeakMap<Plan, Map<string, WifiView>>();

/** Cells to spend per level on each graphics detail level (0 = Eco and Light, 2 = Detailed and Ultra). */
export const CELLS = [600, 1500, 3600] as const;

export function wifiView(plan: Plan, band: WifiBand, maxCells: number): WifiView {
  const key = `${band}|${maxCells}`;
  let per = cache.get(plan);
  if (!per) cache.set(plan, (per = new Map()));
  const hit = per.get(key);
  if (hit) return hit;
  const aps = accessPoints(plan);
  const fit = fitBand(plan, aps, band, surveyOf(plan));
  const ctx = makeCtx(plan, band);
  const grids = new Map<string, Grid>();
  const report: WifiView['report'] = [];
  for (const l of levelsOf(plan)) {
    const g = wifiGrid(plan, band, l.id, { maxCells, cal: fit.cal, ctx, aps });
    if (!g) continue;
    grids.set(l.id, g);
    report.push({ level: l.id, levelName: l.name, rooms: coverageReport(plan, g, fit.cal) });
  }
  const view = { aps, fit, grids, report };
  per.set(key, view);
  return view;
}
