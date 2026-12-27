import { describe, expect, it } from 'vitest';
import {
  IMPORT_PRESETS,
  TIER_MODEL_BUDGET,
  budgetLine,
  cappedTextureBytes,
  defaultDetail,
  formatBytes,
  formatCount,
  importTargets,
  modelTriangles,
  planBudget,
  textureTarget,
} from '@/features/models/domain/model-budget.utils';
import type { ModelStats } from '@/features/models/domain/model-finder.model';

const MB = 1024 * 1024;
const stats = (over: Partial<ModelStats> = {}): ModelStats => ({
  triangles: 10_000,
  farTriangles: null,
  drawCalls: 3,
  materials: 1,
  textures: 3,
  textureBytes: 10 * MB,
  textureMax: 1024,
  fileBytes: 1000,
  ...over,
});

describe('tier table and presets', () => {
  it('keeps the decided numbers', () => {
    expect(TIER_MODEL_BUDGET.eco).toEqual({
      triangles: 100_000,
      textureBytes: 32 * MB,
      texturePx: 512,
      far: true,
    });
    expect(TIER_MODEL_BUDGET.medium.far).toBe(false);
    expect(TIER_MODEL_BUDGET.ultra.texturePx).toBe(4096);
    expect(IMPORT_PRESETS.tiny).toEqual({ near: 3000, far: 600, maxTexture: 256 });
    expect(IMPORT_PRESETS.standard).toEqual({ near: 12_000, far: 2000, maxTexture: 1024 });
  });

  it('picks the default detail per tier', () => {
    expect(['eco', 'low', 'medium', 'high', 'ultra'].map((t) => defaultDetail(t as 'eco'))).toEqual(
      ['light', 'standard', 'standard', 'high', 'high'],
    );
  });
});

describe('importTargets', () => {
  it('never asks for more triangles than the source has', () => {
    expect(importTargets(5000, 'tiny')).toEqual({ near: 3000, far: 500, maxTexture: 256 });
    expect(importTargets(2500, 'light')).toEqual({ near: 2500, far: 417, maxTexture: 512 });
    expect(importTargets(50_000, 'standard')).toEqual({
      near: 12_000,
      far: 2000,
      maxTexture: 1024,
    });
  });
  it('keeps the far group between 300 and the preset', () => {
    expect(importTargets(600, 'high').far).toBe(300);
    expect(importTargets(1_000_000, 'high').far).toBe(3000);
    expect(importTargets(1_000_000, 'light').far).toBe(667);
  });
});

describe('textureTarget', () => {
  it('never enlarges and leaves a small picture alone', () => {
    expect(textureTarget(300, 200, 512)).toEqual([300, 200]);
    expect(textureTarget(512, 512, 512)).toEqual([512, 512]);
  });
  it('shrinks to powers of two, keeping the shape', () => {
    expect(textureTarget(2048, 2048, 512)).toEqual([512, 512]);
    expect(textureTarget(4096, 1024, 1024)).toEqual([1024, 256]);
    expect(textureTarget(3000, 1500, 1024)).toEqual([1024, 512]);
  });
  it('keeps at least 4 pixels', () => {
    expect(textureTarget(4096, 4, 512)).toEqual([512, 4]);
    expect(textureTarget(8192, 2, 512)).toEqual([512, 4]);
  });
});

describe('runtime estimates', () => {
  it('caps texture bytes by the square of the side ratio, never raising them', () => {
    expect(cappedTextureBytes(stats({ textureMax: 2048, textureBytes: 40 * MB }), 'eco')).toBe(
      2.5 * MB,
    );
    expect(cappedTextureBytes(stats({ textureMax: 1024 }), 'high')).toBe(10 * MB);
    expect(cappedTextureBytes(stats({ textureMax: 4096, textureBytes: 64 * MB }), 'ultra')).toBe(
      64 * MB,
    );
    expect(cappedTextureBytes(stats({ textureMax: 0 }), 'eco')).toBe(10 * MB);
  });
  it('uses the far group only where the tier prefers it and the file has one', () => {
    const s = stats({ farTriangles: 800 });
    expect(modelTriangles(s, 'eco')).toBe(800);
    expect(modelTriangles(s, 'low')).toBe(800);
    expect(modelTriangles(s, 'medium')).toBe(10_000);
    expect(modelTriangles(stats(), 'eco')).toBe(10_000);
  });
});

describe('planBudget', () => {
  it('sums triangles per copy and textures once per model', () => {
    const b = planBudget(
      [
        { id: 'a', name: 'Sofa', copies: 3, stats: stats() },
        {
          id: 'b',
          name: 'Bed',
          copies: 1,
          stats: stats({ triangles: 5000, textureBytes: 2 * MB }),
        },
        { id: 'c', name: 'Gone', copies: 2, stats: null },
      ],
      'medium',
    );
    expect(b).toMatchObject({
      triangles: 35_000,
      textureBytes: 12 * MB,
      models: 3,
      unmeasured: 1,
      level: 'ok',
      warnings: [],
    });
    expect(b.limits).toBe(TIER_MODEL_BUDGET.medium);
  });

  it('is ok below 70 percent, near from 70 to 100 and over above, on either limit', () => {
    const tris = (n: number, tier: 'medium' = 'medium') =>
      planBudget(
        [{ id: 'a', name: 'A', copies: 1, stats: stats({ triangles: n, textureBytes: 0 }) }],
        tier,
      ).level;
    expect(tris(279_999)).toBe('ok');
    expect(tris(280_000)).toBe('near');
    expect(tris(400_000)).toBe('near');
    expect(tris(400_001)).toBe('over');
    const tex = (bytes: number) =>
      planBudget(
        [
          {
            id: 'a',
            name: 'A',
            copies: 1,
            stats: stats({ triangles: 1, textureBytes: bytes, textureMax: 2048 }),
          },
        ],
        'medium',
      ).level;
    expect(tex(89 * MB)).toBe('ok');
    expect(tex(100 * MB)).toBe('near');
    expect(tex(129 * MB)).toBe('over');
  });

  it('caps textures by tier, so the same plan is lighter on Eco', () => {
    const lines = [
      {
        id: 'a',
        name: 'A',
        copies: 1,
        stats: stats({ textureBytes: 40 * MB, textureMax: 2048, triangles: 100 }),
      },
    ];
    expect(planBudget(lines, 'medium').textureBytes).toBe(40 * MB);
    expect(planBudget(lines, 'eco').textureBytes).toBe(2.5 * MB);
  });

  it('says in plain words which model is heaviest and what to do', () => {
    const b = planBudget(
      [
        {
          id: 'a',
          name: 'Fridge',
          copies: 60,
          stats: stats({ triangles: 9000, textureBytes: 100 * MB, textureMax: 2048 }),
        },
        { id: 'b', name: 'Lamp', copies: 1, stats: stats() },
      ],
      'medium',
    );
    expect(b.level).toBe('over');
    expect(b.warnings).toHaveLength(2);
    expect(b.warnings.join(' ')).toContain('"Fridge"');
    expect(b.warnings.join(' ')).toMatch(/Light detail/);
    expect(b.warnings.join(' ')).not.toMatch(/[\u2013\u2014]/);
  });

  it('handles an empty plan', () => {
    const b = planBudget([], 'ultra');
    expect(b).toMatchObject({
      triangles: 0,
      textureBytes: 0,
      models: 0,
      unmeasured: 0,
      level: 'ok',
    });
  });
});

describe('formatting', () => {
  it('formats bytes and counts', () => {
    expect(formatBytes(300 * 1024)).toBe('300 KB');
    expect(formatBytes(4.5 * MB)).toBe('4.5 MB');
    expect(formatBytes(12 * MB)).toBe('12 MB');
    expect(formatCount(950)).toBe('950');
    expect(formatCount(4200)).toBe('4.2k');
    expect(formatCount(180_000)).toBe('180k');
    expect(formatCount(1_500_000)).toBe('1.5M');
  });
  it('writes the meter line', () => {
    const b = planBudget(
      [
        {
          id: 'a',
          name: 'A',
          copies: 18,
          stats: stats({ triangles: 10_000, textureBytes: 12 * MB }),
        },
      ],
      'medium',
    );
    expect(budgetLine(b)).toBe('Models: 12 MB textures, 180k triangles of a 400k budget');
  });
});
