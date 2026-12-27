import { describe, expect, it } from 'vitest';
import {
  drawnBudget,
  drawnSummary,
  lineText,
  savingAt,
  type DrawnCopy,
} from '@/features/models/domain/model-drawn.utils';
import type { BudgetLine, ModelStats } from '@/features/models/domain/model-finder.model';

const stats = (over: Partial<ModelStats> = {}): ModelStats => ({
  triangles: 18_000,
  farTriangles: 3000,
  drawCalls: 4,
  materials: 2,
  textures: 2,
  textureBytes: 4 * 1024 * 1024,
  textureMax: 1024,
  fileBytes: 1000,
  ...over,
});
const alex: BudgetLine = { id: 'alex', name: 'ALEX 5 drawers', copies: 6, stats: stats() };
const copy = (modelId: string, level: DrawnCopy['level'], shown = true): DrawnCopy => ({
  modelId,
  level,
  shown,
});

describe('drawnBudget', () => {
  it('counts what the view draws against the placed worst case, per model', () => {
    const reports = [
      copy('alex', 'near'),
      copy('alex', 'near'),
      copy('alex', 'far'),
      copy('alex', 'far'),
      copy('alex', 'far'),
      copy('alex', 'cull'),
    ];
    const b = drawnBudget([alex], reports, 'medium');
    expect(b.total).toBe(6 * 18_000);
    expect(b.drawn).toBe(2 * 18_000 + 3 * 3000);
    const line = b.lines[0];
    expect(line).toMatchObject({ drawnNear: 2, drawnFar: 3, notDrawn: 1, perCopy: 18_000 });
    expect(b.live).toBe(true);
  });

  it('does not count a copy that is off screen or on a hidden storey', () => {
    const b = drawnBudget([alex], [copy('alex', 'near', false), copy('alex', 'near')], 'medium');
    expect(b.drawn).toBe(18_000 + 4 * 18_000); // 4 copies have not reported: worst case
    const all = drawnBudget(
      [{ ...alex, copies: 2 }],
      [copy('alex', 'near', false), copy('alex', 'near')],
      'medium',
    );
    expect(all.drawn).toBe(18_000);
    expect(all.lines[0].notDrawn).toBe(1);
  });

  it('is the worst case until the scene has reported', () => {
    const b = drawnBudget([alex], [], 'medium');
    expect(b.drawn).toBe(b.total);
    expect(b.live).toBe(false);
  });

  it('draws the far level on Eco and Light, as the tier says', () => {
    const b = drawnBudget([alex], [], 'eco');
    expect(b.total).toBe(6 * 3000);
    expect(b.lines[0]).toMatchObject({ drawnFar: 6, drawnNear: 0, perCopy: 3000 });
  });

  it('skips a model whose file is not on this device and sorts heaviest first', () => {
    const small: BudgetLine = {
      id: 'dot',
      name: 'Echo Dot',
      copies: 1,
      stats: stats({ triangles: 900, farTriangles: null }),
    };
    const gone: BudgetLine = { id: 'x', name: 'Gone', copies: 3, stats: null };
    const b = drawnBudget([small, gone, alex], [], 'medium');
    expect(b.lines.map((l) => l.id)).toEqual(['alex', 'dot']);
  });

  it('lists the heaviest with what optimising would save, never a model already light', () => {
    const b = drawnBudget(
      [alex, { id: 'dot', name: 'Echo Dot', copies: 4, stats: stats({ triangles: 900 }) }],
      [],
      'medium',
    );
    expect(b.heaviest.map((l) => l.id)).toEqual(['alex']);
    expect(b.heaviest[0].saving).toBe(6 * (18_000 - 3000));
  });
});

describe('savingAt', () => {
  it('is the placed triangles over the preset, for every copy', () => {
    expect(savingAt(stats(), 2, 'medium')).toBe(2 * 15_000); // the lowest preset, Tiny, keeps 3000
    expect(savingAt(stats(), 2, 'medium', 'light')).toBe(2 * 14_000);
    expect(savingAt(stats(), 2, 'medium', 'standard')).toBe(2 * 6000);
  });
  it('is nothing where the tier draws the far level anyway', () => {
    expect(savingAt(stats(), 5, 'eco')).toBe(0);
  });
});

describe('text', () => {
  it('writes the per-model line the owner reads', () => {
    const b = drawnBudget(
      [alex],
      [
        copy('alex', 'near'),
        copy('alex', 'near'),
        copy('alex', 'far'),
        copy('alex', 'far'),
        copy('alex', 'far'),
        copy('alex', 'far'),
      ],
      'medium',
    );
    expect(lineText(b.lines[0])).toBe(
      'ALEX 5 drawers: 18k triangles x 6 copies, drawn 2 near + 4 far = 48k',
    );
    expect(drawnSummary(b)).toBe('Drawn now: 48k triangles. Placed in all: 108k.');
  });
  it('says when none of a model is drawn', () => {
    const b = drawnBudget([{ ...alex, copies: 1 }], [copy('alex', 'cull')], 'medium');
    expect(lineText(b.lines[0])).toBe('ALEX 5 drawers: 18k triangles, not drawn now');
  });
});
