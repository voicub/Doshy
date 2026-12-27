import { describe, expect, it } from 'vitest';
import { IMPORT_PRESETS, TIER_MODEL_BUDGET } from '@/features/models/domain/model-budget.utils';
import { drawnBudget } from '@/features/models/domain/model-drawn.utils';
import {
  fitAfter,
  fitHeader,
  fitSummary,
  fitTotals,
  planFit,
  proposalText,
  type FitLine,
} from '@/features/models/domain/model-fit.utils';
import type { ModelStats } from '@/features/models/domain/model-finder.model';

const MIB = 1024 * 1024;
const stats = (over: Partial<ModelStats> = {}): ModelStats => ({
  triangles: 30_000,
  farTriangles: null,
  drawCalls: 4,
  materials: 2,
  textures: 3,
  textureBytes: 16 * MIB,
  textureMax: 2048,
  fileBytes: 1,
  ...over,
});
const line = (kind: string, over: Partial<FitLine> = {}): FitLine => ({
  id: `m_${kind}`,
  name: kind,
  copies: 1,
  stats: stats(),
  kind,
  size: { w: 1.5, d: 0.5, h: 1.2 },
  ...over,
});
const plan = (lines: FitLine[], tier: 'eco' | 'low' | 'medium' | 'high' | 'ultra' = 'medium') =>
  planFit(lines, drawnBudget(lines, [], tier), tier);

describe('planFit: what is proposed', () => {
  it('steps a heavy model down one preset at a time and predicts what it saves', () => {
    const [p] = plan([line('alex', { copies: 4 })]).proposals;
    expect(p).toMatchObject({
      kind: 'alex',
      modelId: 'm_alex',
      preset: 'standard',
      reason: 'detail',
      copies: 4,
    });
    expect(p.placed).toEqual({ before: 120_000, after: 48_000 });
    expect(p.drawn).toEqual({ before: 120_000, after: 48_000 });
    expect(p.textures.before).toBe(16 * MIB);
    expect(p.textures.after).toBe(4 * MIB); // 2048 px pictures become 1024 px: a quarter of the memory
    expect(p.drawCalls).toEqual({ before: 16, after: 8 }); // one per material
  });

  it('proposes nothing for a model at or under 3000 triangles with pictures of 256 px, at the lowest preset (Tiny), or whose file is not on this device', () => {
    const lines = [
      line('small', { stats: stats({ triangles: 2_800, textureMax: 256, textureBytes: MIB }) }),
      line('done', { optimise: { preset: 'tiny', from: 'm_o' } }),
      line('missing', { stats: null }),
    ];
    expect(plan(lines).proposals).toEqual([]);
  });

  it('starts below the preset a piece was already optimised at', () => {
    const [p, ...rest] = plan([
      line('alex', {
        stats: stats({ triangles: 11_900 }), // what a Standard re-optimise leaves
        optimise: { preset: 'standard', from: 'm_o' },
      }),
    ]).proposals;
    expect(p.preset).toBe('light');
    expect(rest).toEqual([]);
  });

  it('does not offer fewer triangles again to a model the optimiser could not bring under its preset (a baked atlas stops at its floor)', () => {
    const floor = line('alex', {
      stats: stats({ triangles: 18_000, textureMax: 0, textureBytes: 0 }),
      optimise: { preset: 'standard', from: 'm_o' },
    });
    expect(plan([floor]).proposals).toEqual([]);
    // one that did reach its preset can still go lower
    expect(
      plan([{ ...floor, stats: stats({ triangles: 11_900, textureMax: 0, textureBytes: 0 }) }])
        .proposals[0]?.preset,
    ).toBe('light');
  });

  it('shrinks only the pictures of a small model whose picture is far bigger than it is ever drawn', () => {
    const small = line('mug', {
      stats: stats({ triangles: 2_500, textureMax: 2048, textureBytes: 16 * MIB }),
      size: { w: 0.3, d: 0.3, h: 0.35 },
    });
    const [p] = plan([small]).proposals;
    expect(p).toMatchObject({ preset: 'standard', reason: 'pictures' });
    expect(p.placed.after).toBe(p.placed.before); // no triangle is given up
    expect(p.textures.after).toBeLessThan(p.textures.before);
    expect(IMPORT_PRESETS[p.preset].maxTexture).toBe(1024);
    expect(proposalText(p)).toContain('smaller pictures only');
    // the same model drawn big keeps its pictures, and a 1024 px picture is already small enough
    expect(plan([{ ...small, size: { w: 1.6, d: 0.5, h: 0.8 } }]).proposals).toEqual([]);
    // Tiny is the only step left for a small model with a 1024 px picture
    expect(
      plan([{ ...small, stats: stats({ triangles: 2_500, textureMax: 1024 }) }]).proposals.map(
        (p) => p.preset,
      ),
    ).toEqual(['tiny']);
  });

  it('scales what the view draws of a model by what the placed copies would lose', () => {
    const lines = [line('alex', { copies: 4 })];
    const reports = [
      { modelId: 'm_alex', level: 'near' as const, shown: true },
      { modelId: 'm_alex', level: 'cull' as const, shown: true },
    ];
    const drawn = drawnBudget(lines, reports, 'medium');
    const [p] = planFit(lines, drawn, 'medium').proposals;
    // 1 copy at near (30000), 1 reported not drawn, 2 not reported yet counted at the tier's level: 90000 drawn
    expect(p.drawn.before).toBe(90_000);
    expect(p.drawn.after).toBe(36_000);
  });

  it('counts the far level on tiers that draw it', () => {
    const l = line('alex', { copies: 5, stats: stats({ farTriangles: 5_000 }) });
    const [p] = plan([l], 'low').proposals;
    expect(p.placed.before).toBe(25_000); // 5 copies x the far level
    expect(p.placed.after).toBeLessThan(p.placed.before);
    expect(p.placed.after).toBeGreaterThan(0);
  });
});

describe('planFit: fit to budget', () => {
  const home = (): FitLine[] => [
    line('big', { copies: 6, stats: stats({ triangles: 31_000 }) }),
    line('mid', {
      copies: 3,
      stats: stats({ triangles: 14_000, textureMax: 1024, textureBytes: 4 * MIB }),
    }),
    line('tiny', {
      copies: 2,
      stats: stats({ triangles: 3_000, textureMax: 512, textureBytes: MIB }),
    }),
  ];

  it('is over budget: picks steps until the placed triangles fit, best saving per lost quality first', () => {
    const lines = home();
    const result = plan(lines, 'low'); // 186k + 42k + 6k = 234k of a 200k budget
    expect(result.over).toBe(true);
    expect(result.before.placed).toBe(234_000);
    expect(result.met).toBe(true);
    expect(result.after.placed).toBeLessThanOrEqual(TIER_MODEL_BUDGET.low.triangles);
    expect(result.proposals.map((p) => p.kind)).not.toContain('tiny'); // nothing to gain there
    // one proposal per model, and not more steps than needed: dropping the last one would be over again
    expect(new Set(result.proposals.map((p) => p.kind)).size).toBe(result.proposals.length);
    for (const p of result.proposals)
      expect(
        fitAfter(
          result.before,
          result.proposals.filter((q) => q !== p),
        ).placed,
      ).toBeGreaterThan(TIER_MODEL_BUDGET.low.triangles - 1);
    expect(result.after).toEqual(fitAfter(result.before, result.proposals));
  });

  it('may step a model down twice (High to Standard to Light) when one step is not enough', () => {
    const result = plan(
      [line('big', { copies: 20, stats: stats({ triangles: 31_000 }) })],
      'ultra',
    );
    // 620k of 1.5M is fine: nothing is over, so the gentlest step is offered
    expect(result.over).toBe(false);
    expect(result.proposals[0].preset).toBe('standard');
    const crowded = plan(
      [line('big', { copies: 60, stats: stats({ triangles: 31_000 }) })],
      'ultra',
    ); // 1.86M
    expect(crowded.over).toBe(true);
    expect(crowded.met).toBe(true);
    expect(crowded.proposals[0].preset).toBe('standard'); // 60 x 12k = 720k is enough: no deeper than needed
    const eco = plan([line('big', { copies: 12, stats: stats({ triangles: 31_000 }) })], 'eco'); // 372k of 100k
    expect(eco.proposals[0].preset).toBe('light'); // Standard would leave 144k: it takes the second step
    expect(eco.after.placed).toBe(48_000);
    expect(eco.met).toBe(true);
  });

  it('says so when the budget cannot be met even after everything', () => {
    const lines = [
      line('chair', {
        copies: 40,
        stats: stats({ triangles: 2_800, textureMax: 256, textureBytes: MIB }),
      }),
    ];
    const result = plan(lines, 'eco'); // 112k of 100k, and a chair under 3000 triangles with 256 px pictures has nothing to give
    expect(result.over).toBe(true);
    expect(result.proposals).toEqual([]);
    expect(result.met).toBe(false);
    const partly = plan([...lines, line('big', { copies: 1 })], 'eco');
    expect(partly.proposals.map((p) => p.kind)).toEqual(['big']);
    expect(partly.met).toBe(false);
  });

  it('reads the picture memory budget too', () => {
    // 11 models of 16 MB pictures on Eco (512 px cap): 11 x 1 MB is fine; on Ultra (4096 px) nothing is capped
    const many = Array.from({ length: 10 }, (_, i) =>
      line(`m${i}`, {
        stats: stats({ triangles: 20_000, textureBytes: 64 * MIB, textureMax: 4096 }),
      }),
    );
    const result = plan(many, 'low'); // 10 x 64 MB x (1024/4096)^2 = 40 MB of 64 MB: within; triangles 200k = at the limit
    expect(result.over).toBe(false);
    const ultra = planFit(many, drawnBudget(many, [], 'ultra'), 'ultra'); // 640 MB of 512 MB
    expect(ultra.over).toBe(true);
    expect(ultra.after.textureBytes).toBeLessThanOrEqual(TIER_MODEL_BUDGET.ultra.textureBytes);
  });
});

describe('totals and wording', () => {
  it('formats the one line summary and the dialog header', () => {
    const before = { drawn: 180_000, placed: 210_000, textureBytes: 24 * MIB, drawCalls: 10 };
    const after = { drawn: 96_000, placed: 118_000, textureBytes: 12 * MIB, drawCalls: 6 };
    expect(fitSummary(before, after)).toBe('180k to 96k triangles drawn, 24 MB to 12 MB pictures');
    expect(fitHeader(before, after, 'low')).toBe(
      'Now: 180k drawn, 210k placed of 200k budget. After: 96k drawn, 118k placed.',
    );
  });

  it('sums the totals of the measured lines only, each model once for pictures', () => {
    const lines = [line('a', { copies: 2 }), line('b', { stats: null }), line('c')];
    const totals = fitTotals(lines, drawnBudget(lines, [], 'medium'), 'medium');
    expect(totals).toMatchObject({ placed: 90_000, drawn: 90_000, drawCalls: 12 });
    expect(totals.textureBytes).toBe(2 * 16 * MIB * Math.min(1, (2048 / 2048) ** 2));
  });

  it('writes a proposal as a plain sentence without dashes', () => {
    const [p] = plan([line('ALEX 5 drawers', { copies: 2 })]).proposals;
    const text = proposalText(p);
    expect(text).toBe(
      'ALEX 5 drawers to Standard: 60k to 24k triangles placed, pictures 16 MB to 4 MB, 8 draw calls to 4',
    );
    expect(text).not.toMatch(/[\u2013\u2014]/);
  });
});

describe('planFit: the Tiny rung', () => {
  it('is the last step of the ladder: a small model with 512 px pictures goes to 256 px, pictures only', () => {
    const chair = line('chair', {
      stats: stats({ triangles: 2_800, textureMax: 512, textureBytes: 4 * MIB }),
      size: { w: 0.5, d: 0.5, h: 0.9 },
      optimise: { preset: 'light', from: 'm_o' },
    });
    const [p] = plan([chair]).proposals;
    expect(p).toMatchObject({ preset: 'tiny', reason: 'pictures' });
    expect(IMPORT_PRESETS[p.preset].maxTexture).toBe(256);
    expect(p.textures.after).toBe(MIB); // a quarter of the memory
    expect(proposalText(p)).toContain('to Tiny');
  });

  it('is not offered for a model drawn big (a sofa shows its pictures)', () => {
    const sofa = line('sofa', {
      stats: stats({ triangles: 2_800, textureMax: 512, textureBytes: 4 * MIB }),
      size: { w: 2.3, d: 1.5, h: 0.9 },
      optimise: { preset: 'light', from: 'm_o' },
    });
    expect(plan([sofa]).proposals).toEqual([]);
  });
});
