import type { Tier } from '@/core/lib/quality.store';
import type {
  BudgetLevel,
  BudgetLine,
  ImportDetail,
  ModelStats,
  ModelTierBudget,
  PlanBudget,
} from './model-finder.model';

const MIB = 1024 * 1024;

/**
 * What a plan's models may cost per quality tier (Balanced is `medium`). Triangles count every placed copy, texture bytes count each
 * different model once (copies share their pictures). `texturePx` only ever shrinks a picture at load time, so Balanced and up leave
 * imports untouched; `far` lets Eco and Low draw the "far" level of detail of a file that has one.
 */
export const TIER_MODEL_BUDGET: Record<Tier, ModelTierBudget> = {
  eco: { triangles: 100_000, textureBytes: 32 * MIB, texturePx: 512, far: true },
  low: { triangles: 200_000, textureBytes: 64 * MIB, texturePx: 1024, far: true },
  medium: { triangles: 400_000, textureBytes: 128 * MIB, texturePx: 2048, far: false },
  high: { triangles: 800_000, textureBytes: 256 * MIB, texturePx: 2048, far: false },
  ultra: { triangles: 1_500_000, textureBytes: 512 * MIB, texturePx: 4096, far: false },
};

/** How much an import keeps: triangles of the near and far groups (upper limits) and the biggest picture side. Stored files do not depend on the tier. */
export const IMPORT_PRESETS: Record<
  ImportDetail,
  { near: number; far: number; maxTexture: number }
> = {
  tiny: { near: 3000, far: 600, maxTexture: 256 },
  light: { near: 4000, far: 800, maxTexture: 512 },
  standard: { near: 12_000, far: 2000, maxTexture: 1024 },
  high: { near: 30_000, far: 3000, maxTexture: 2048 },
};

/** A far group is about a sixth of the near one, never below this many triangles (a piece stays recognisable). */
const FAR_MIN = 300;
const FAR_RATIO = 6;
/** Meter levels: under this share of either limit all is well, up to the limit it is close, above it is over. */
const NEAR_SHARE = 0.7;
/** The smallest picture side kept when a texture is shrunk. */
const MIN_SIDE = 4;

/** The triangle targets of an import: the near group keeps the source's triangles up to the preset, the far one a sixth of that within its range. */
export function importTargets(
  sourceTriangles: number,
  detail: ImportDetail,
): { near: number; far: number; maxTexture: number } {
  const p = IMPORT_PRESETS[detail];
  const near = Math.min(sourceTriangles, p.near);
  const far = Math.round(Math.min(p.far, Math.max(FAR_MIN, near / FAR_RATIO)));
  return { near, far, maxTexture: p.maxTexture };
}

/** The import detail a tier starts with: Eco Light, Low and Balanced Standard, High and Ultra High. */
export function defaultDetail(tier: Tier): ImportDetail {
  return tier === 'eco' ? 'light' : tier === 'high' || tier === 'ultra' ? 'high' : 'standard';
}

const floorPow2 = (n: number) => 2 ** Math.floor(Math.log2(Math.max(1, n) + 1e-6));

/** The size a picture is shrunk to so its longest side fits `maxPx`: never larger, same shape, each side a power of two (min 4) when shrinking. */
export function textureTarget(w: number, h: number, maxPx: number): [number, number] {
  if (Math.max(w, h) <= maxPx) return [w, h];
  const k = maxPx / Math.max(w, h);
  return [Math.max(MIN_SIDE, floorPow2(w * k)), Math.max(MIN_SIDE, floorPow2(h * k))];
}

/** Estimated texture bytes once the tier's picture cap is applied (area scales with the square of the side; 0 max means unmeasured, unchanged). */
export function cappedTextureBytes(stats: ModelStats, tier: Tier): number {
  if (stats.textureMax <= 0) return stats.textureBytes;
  const side = TIER_MODEL_BUDGET[tier].texturePx / stats.textureMax;
  return stats.textureBytes * Math.min(1, side * side);
}

/** Triangles one copy draws at this tier: the far group when the tier prefers it and the file has one. */
export function modelTriangles(stats: ModelStats, tier: Tier): number {
  return TIER_MODEL_BUDGET[tier].far && stats.farTriangles !== null
    ? stats.farTriangles
    : stats.triangles;
}

/** Bytes as the owner reads them: "512 KB", "4.5 MB", "12 MB". */
export function formatBytes(bytes: number): string {
  const mb = bytes / MIB;
  if (mb < 1) return `${Math.round(bytes / 1024)} KB`;
  return mb < 10 ? `${Number(mb.toFixed(1))} MB` : `${Math.round(mb)} MB`;
}

/** A count with a k (thousand) or M (million) suffix: 950, 4.2k, 180k, 1.5M. */
export function formatCount(n: number): string {
  if (n < 1000) return String(Math.round(n));
  if (n < 1_000_000)
    return n < 10_000 ? `${Number((n / 1000).toFixed(1))}k` : `${Math.round(n / 1000)}k`;
  return `${Number((n / 1_000_000).toFixed(1))}M`;
}

function levelOf(ratio: number): BudgetLevel {
  return ratio > 1 ? 'over' : ratio >= NEAR_SHARE ? 'near' : 'ok';
}

function warningsFor(
  level: BudgetLevel,
  lines: BudgetLine[],
  tier: Tier,
  triRatio: number,
  texRatio: number,
): string[] {
  if (level === 'ok') return [];
  const measured = lines.filter((l): l is BudgetLine & { stats: ModelStats } => l.stats !== null);
  const worst = (cost: (l: (typeof measured)[number]) => number) =>
    measured.reduce<(typeof measured)[number] | null>(
      (a, l) => (!a || cost(l) > cost(a) ? l : a),
      null,
    );
  const out: string[] = [];
  const lead = level === 'over' ? 'Your plan uses more than' : 'Your plan is close to';
  if (texRatio >= NEAR_SHARE) {
    const m = worst((l) => cappedTextureBytes(l.stats, tier));
    out.push(
      `${lead} the picture memory this quality level has. ${m ? `"${m.name}" takes the most (${formatBytes(cappedTextureBytes(m.stats, tier))}). ` : ''}Re-import the heaviest models with the Light detail, use fewer different models, or lower the picture size.`,
    );
  }
  if (triRatio >= NEAR_SHARE) {
    const m = worst((l) => l.copies * modelTriangles(l.stats, tier));
    out.push(
      `${lead} the shape detail this quality level has. ${m ? `"${m.name}" is the heaviest (${m.copies} ${m.copies === 1 ? 'copy' : 'copies'}). ` : ''}Use the Light detail, place fewer copies of it, or pick a lighter model.`,
    );
  }
  return out;
}

/** The meter: totals over the plan's model lines at a tier, the tier's limits, the level and plain sentences for what is too much. */
export function planBudget(lines: BudgetLine[], tier: Tier): PlanBudget {
  const limits = TIER_MODEL_BUDGET[tier];
  const textures = new Map<string, number>();
  let triangles = 0;
  let unmeasured = 0;
  for (const l of lines) {
    if (!l.stats) {
      unmeasured++;
      continue;
    }
    triangles += l.copies * modelTriangles(l.stats, tier);
    textures.set(l.id, cappedTextureBytes(l.stats, tier));
  }
  const textureBytes = [...textures.values()].reduce((a, b) => a + b, 0);
  const triRatio = triangles / limits.triangles;
  const texRatio = textureBytes / limits.textureBytes;
  const level = levelOf(Math.max(triRatio, texRatio));
  return {
    triangles,
    textureBytes,
    models: new Set(lines.map((l) => l.id)).size,
    unmeasured,
    limits,
    level,
    warnings: warningsFor(level, lines, tier, triRatio, texRatio),
  };
}

/** The meter's one line: "Models: 12 MB textures, 180k triangles of a 400k budget". */
export function budgetLine(b: PlanBudget): string {
  return `Models: ${formatBytes(b.textureBytes)} textures, ${formatCount(b.triangles)} triangles of a ${formatCount(b.limits.triangles)} budget`;
}
