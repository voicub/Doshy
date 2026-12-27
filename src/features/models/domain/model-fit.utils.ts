import type { Tier } from '@/core/lib/quality.store';
import {
  IMPORT_PRESETS,
  TIER_MODEL_BUDGET,
  cappedTextureBytes,
  formatBytes,
  formatCount,
  importTargets,
  modelTriangles,
} from './model-budget.utils';
import type { DrawnBudget } from './model-drawn.utils';
import type { BudgetLine, ImportDetail, ModelStats } from './model-finder.model';
import { PRESET_LABEL, PRESET_ORDER, type PieceOptimise } from './piece-optimise.utils';

/**
 * "Fit to budget" and "Optimise my home": what re-optimising the plan's imported models would save, and which of it to do to get under the tier's budget.
 * Pure. A re-optimise always starts again from the original file (src/features/models/domain/piece-optimise.utils.ts), so a rung is "this model at preset P" and
 * the numbers below are predictions from the model's measured stats: the optimiser has the last word (a baked product model can stop short of the preset's
 * triangles, docs/models.md), which is why the dialog shows the real numbers after it ran and plans again.
 */

/** One model of the plan with what the planner needs: the budget line, the piece that draws it, that piece's size in metres and how it was optimised before. */
export type FitLine = BudgetLine & {
  kind: string;
  size: { w: number; d: number; h: number };
  optimise?: PieceOptimise;
};

/** Why a model is proposed: too many triangles, or a picture far bigger than the model can ever be drawn at. */
export type FitReason = 'detail' | 'pictures';

type Change = { before: number; after: number };

/** One re-optimise: the piece, the preset and what it is expected to change (each number is for all placed copies of the model). */
export type FitProposal = {
  id: string;
  kind: string;
  modelId: string;
  name: string;
  copies: number;
  preset: ImportDetail;
  reason: FitReason;
  /** Triangles of all placed copies at the tier's level (the worst case the meter counts). */
  placed: Change;
  /** Triangles the current view draws of this model (scaled from what it draws now). */
  drawn: Change;
  /** Picture memory of the model (counted once, copies share it) at the tier's picture cap. */
  textures: Change;
  /** Draw calls of all placed copies, full detail. */
  drawCalls: Change;
  /** How much picture and shape quality it gives up, 0 to about 1.5. */
  loss: number;
};

/** What the whole plan's models cost: triangles drawn in the view, placed worst case, picture memory (each model once) and draw calls. */
export type FitTotals = { drawn: number; placed: number; textureBytes: number; drawCalls: number };

export type FitPlan = {
  /** Best first. When the plan is over budget these are the ones needed to fit it (fewest losses first); otherwise the gentlest useful step of each heavy model. */
  proposals: FitProposal[];
  before: FitTotals;
  /** The totals if every proposal is applied. */
  after: FitTotals;
  /** Whether the placed triangles or the picture memory are over the tier's budget now. */
  over: boolean;
  /** Whether the budget holds after the proposals (always true when not over). False: it cannot be met even after everything. */
  met: boolean;
};

/** A model at or under this many triangles has nothing to gain from fewer (the Light preset keeps that many). */
export const LOW_TRIANGLES = IMPORT_PRESETS.light.near;
/** A model whose longest side is under this many metres is never drawn big enough to show a picture over `BIG_PICTURE`. */
const SMALL_METRES = 1;
const BIG_PICTURE = 1024;
/** A change loses at least this much (so a picture-only one is never free in the ranking). */
const MIN_LOSS = 0.02;
/** A picture side counts half as much as a triangle count when quality lost is added up. */
const SIDE_WEIGHT = 0.5;

type Measured = FitLine & { stats: ModelStats };
const isMeasured = (l: FitLine): l is Measured => l.stats !== null;

type Predicted = { stats: ModelStats; perCopy: number; textures: number };

/** The model's stats once re-optimised at `preset`: triangles and pictures never grow, the draw calls fall to one per material. */
function predict(s: ModelStats, preset: ImportDetail, tier: Tier): Predicted {
  const p = IMPORT_PRESETS[preset];
  const near = Math.min(s.triangles, p.near);
  const far =
    s.farTriangles === null ? null : Math.min(s.farTriangles, importTargets(near, preset).far);
  const side = s.textureMax > 0 ? Math.min(s.textureMax, p.maxTexture) : 0;
  const stats: ModelStats = {
    ...s,
    triangles: near,
    farTriangles: far,
    textureMax: side,
    textureBytes: s.textureMax > 0 ? s.textureBytes * (side / s.textureMax) ** 2 : s.textureBytes,
    drawCalls: Math.min(s.drawCalls, Math.max(1, s.materials)),
  };
  return { stats, perCopy: modelTriangles(stats, tier), textures: cappedTextureBytes(stats, tier) };
}

/** The reason this rung is worth proposing, or null. */
function reasonFor(
  l: Measured,
  preset: ImportDetail,
  after: Predicted,
  tier: Tier,
): FitReason | null {
  // an optimised model still over its preset's triangles hit the optimiser's floor (a baked uv atlas cannot be simplified, docs/models.md): lower presets stop there too
  const stalled = !!l.optimise && l.stats.triangles > IMPORT_PRESETS[l.optimise.preset].near;
  if (
    !stalled &&
    l.stats.triangles > (preset === 'tiny' ? IMPORT_PRESETS.tiny.near : LOW_TRIANGLES) &&
    after.perCopy < modelTriangles(l.stats, tier)
  )
    return 'detail';
  const picture = IMPORT_PRESETS[preset].maxTexture;
  const small = Math.max(l.size.w, l.size.d, l.size.h) < SMALL_METRES;
  // Tiny: a small model gives up pictures over 256 px (it is rarely close enough to show them), whatever its triangles
  if (preset === 'tiny') return small && l.stats.textureMax > picture ? 'pictures' : null;
  // a picture over 1024 px on a model under a metre: the lower preset's picture size, never the Light one, and no triangle is given up
  return small &&
    l.stats.textureMax > BIG_PICTURE &&
    picture >= BIG_PICTURE &&
    picture < l.stats.textureMax &&
    after.stats.triangles === l.stats.triangles
    ? 'pictures'
    : null;
}

const saved = (c: Change) => c.before - c.after;

/** Every useful re-optimise of one model, from the gentlest preset to the lightest; each is "now to this preset". Empty for a model at the lowest preset or with nothing to gain. */
function ladder(l: Measured, drawnNow: number | undefined, tier: Tier): FitProposal[] {
  const now = l.optimise?.preset ?? PRESET_ORDER[0];
  const perCopy = modelTriangles(l.stats, tier);
  const placedNow = l.copies * perCopy;
  const drawn = drawnNow ?? placedNow;
  const out: FitProposal[] = [];
  for (const preset of PRESET_ORDER.slice(PRESET_ORDER.indexOf(now) + 1)) {
    const a = predict(l.stats, preset, tier);
    const reason = reasonFor(l, preset, a, tier);
    if (!reason) continue;
    const triLoss = l.stats.triangles > 0 ? 1 - a.stats.triangles / l.stats.triangles : 0;
    const sideLoss = l.stats.textureMax > 0 ? 1 - a.stats.textureMax / l.stats.textureMax : 0;
    out.push({
      id: `${l.kind}:${preset}`,
      kind: l.kind,
      modelId: l.id,
      name: l.name,
      copies: l.copies,
      preset,
      reason,
      placed: { before: placedNow, after: l.copies * a.perCopy },
      drawn: { before: drawn, after: perCopy > 0 ? drawn * (a.perCopy / perCopy) : drawn },
      textures: { before: cappedTextureBytes(l.stats, tier), after: a.textures },
      drawCalls: { before: l.copies * l.stats.drawCalls, after: l.copies * a.stats.drawCalls },
      loss: Math.max(MIN_LOSS, triLoss + SIDE_WEIGHT * sideLoss),
    });
  }
  return out;
}

/** What a proposal is worth against the budget, per quality given up (a share of the triangle budget plus a share of the picture budget). */
export function fitScore(p: FitProposal, tier: Tier): number {
  const limits = TIER_MODEL_BUDGET[tier];
  return (saved(p.placed) / limits.triangles + saved(p.textures) / limits.textureBytes) / p.loss;
}

/** The plan's totals now. `drawn` is what the scene reports (or the placed worst case before it has drawn). */
export function fitTotals(lines: readonly FitLine[], drawn: DrawnBudget, tier: Tier): FitTotals {
  const byId = new Map(drawn.lines.map((l) => [l.id, l.drawn]));
  const textures = new Map<string, number>();
  const totals: FitTotals = { drawn: 0, placed: 0, textureBytes: 0, drawCalls: 0 };
  for (const l of lines.filter(isMeasured)) {
    const placed = l.copies * modelTriangles(l.stats, tier);
    totals.placed += placed;
    totals.drawn += byId.get(l.id) ?? placed;
    totals.drawCalls += l.copies * l.stats.drawCalls;
    textures.set(l.id, cappedTextureBytes(l.stats, tier));
  }
  totals.textureBytes = [...textures.values()].reduce((a, b) => a + b, 0);
  return totals;
}

/** The totals with these proposals applied (at most one per model: they are all "now to a preset"). */
export function fitAfter(before: FitTotals, proposals: readonly FitProposal[]): FitTotals {
  const sum = (pick: (p: FitProposal) => Change) =>
    proposals.reduce((n, p) => n + saved(pick(p)), 0);
  return {
    drawn: before.drawn - sum((p) => p.drawn),
    placed: before.placed - sum((p) => p.placed),
    textureBytes: before.textureBytes - sum((p) => p.textures),
    drawCalls: before.drawCalls - sum((p) => p.drawCalls),
  };
}

const within = (t: FitTotals, tier: Tier) =>
  t.placed <= TIER_MODEL_BUDGET[tier].triangles &&
  t.textureBytes <= TIER_MODEL_BUDGET[tier].textureBytes;

/** How many steps of each ladder to take to fit the budget: always the one that takes the most off the budget per quality it gives up. */
function stepsToFit(ladders: readonly FitProposal[][], before: FitTotals, tier: Tier): number[] {
  const limits = TIER_MODEL_BUDGET[tier];
  const taken = ladders.map(() => 0);
  const gainOf = (steps: readonly FitProposal[], n: number, pick: (p: FitProposal) => Change) =>
    saved(pick(steps[n])) - (n > 0 ? saved(pick(steps[n - 1])) : 0);
  let placed = before.placed;
  let textures = before.textureBytes;
  while (placed > limits.triangles || textures > limits.textureBytes) {
    const triWeight = placed > limits.triangles ? 1 / limits.triangles : 0;
    const texWeight = textures > limits.textureBytes ? 1 / limits.textureBytes : 0;
    let best = -1;
    let bestScore = 0;
    ladders.forEach((steps, i) => {
      const n = taken[i];
      if (!steps[n]) return;
      const gain =
        triWeight * gainOf(steps, n, (p) => p.placed) +
        texWeight * gainOf(steps, n, (p) => p.textures);
      const score = gain / Math.max(MIN_LOSS, steps[n].loss - (n > 0 ? steps[n - 1].loss : 0));
      if (score > bestScore) {
        best = i;
        bestScore = score;
      }
    });
    if (best < 0) break;
    placed -= gainOf(ladders[best], taken[best], (p) => p.placed);
    textures -= gainOf(ladders[best], taken[best], (p) => p.textures);
    taken[best]++;
  }
  return taken;
}

/**
 * The plan's re-optimise proposals. Over budget: pick steps greedily, the one that takes the most off the budget per quality it gives up first (a model may
 * step down twice, High to Standard to Light), until the placed triangles and the picture memory are within the tier's budget, and say when they cannot be.
 * Within budget: the gentlest useful step of each model, best first (the owner may still want a faster home). A model whose file is not on this device
 * (`stats` null) is never proposed.
 */
export function planFit(lines: readonly FitLine[], drawn: DrawnBudget, tier: Tier): FitPlan {
  const byId = new Map(drawn.lines.map((l) => [l.id, l.drawn]));
  const ladders = lines.filter(isMeasured).map((l) => ladder(l, byId.get(l.id), tier));
  const before = fitTotals(lines, drawn, tier);
  const over = !within(before, tier);
  const taken = over ? stepsToFit(ladders, before, tier) : ladders.map(() => 1);
  const proposals = ladders
    .flatMap((steps, i) => (taken[i] > 0 && steps[taken[i] - 1] ? [steps[taken[i] - 1]] : []))
    .sort((a, b) => fitScore(b, tier) - fitScore(a, tier));
  const after = fitAfter(before, proposals);
  return { proposals, before, after, over, met: !over || within(after, tier) };
}

/** "180k to 96k triangles drawn, 24 MB to 12 MB pictures". */
export function fitSummary(before: FitTotals, after: FitTotals): string {
  return `${formatCount(before.drawn)} to ${formatCount(after.drawn)} triangles drawn, ${formatBytes(before.textureBytes)} to ${formatBytes(after.textureBytes)} pictures`;
}

/** The dialog's header: "Now: 180k drawn, 210k placed of 200k budget. After: 96k drawn, 118k placed." */
export function fitHeader(before: FitTotals, after: FitTotals, tier: Tier): string {
  return `Now: ${formatCount(before.drawn)} drawn, ${formatCount(before.placed)} placed of ${formatCount(TIER_MODEL_BUDGET[tier].triangles)} budget. After: ${formatCount(after.drawn)} drawn, ${formatCount(after.placed)} placed.`;
}

/** One proposal as a sentence: "ALEX 5 drawers to Light: 18k to 4k triangles placed, pictures 12 MB to 3 MB, 3 draw calls to 2". */
export function proposalText(p: FitProposal): string {
  const tri = `${formatCount(p.placed.before)} to ${formatCount(p.placed.after)} triangles placed`;
  const pictures =
    Math.round(p.textures.before) === Math.round(p.textures.after)
      ? ''
      : `, pictures ${formatBytes(p.textures.before)} to ${formatBytes(p.textures.after)}`;
  const calls =
    p.drawCalls.after < p.drawCalls.before
      ? `, ${Math.round(p.drawCalls.before)} draw calls to ${Math.round(p.drawCalls.after)}`
      : '';
  const reason = p.reason === 'pictures' ? ' (smaller pictures only)' : '';
  return `${p.name} to ${PRESET_LABEL[p.preset]}${reason}: ${tri}${pictures}${calls}`;
}
