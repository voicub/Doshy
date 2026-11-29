import { afterEach, describe, expect, it } from 'vitest';
import {
  atlasH,
  atlasW,
  grey,
  leaf,
  setTilePx,
  tile,
} from '@/features/vegetation/domain/foliage-atlas-kit.utils';
import { ATLAS_COLS, ATLAS_ROWS } from '@/features/vegetation/domain/veg-builder.utils';
import { recordingContext } from './canvas-recorder.fixture';

afterEach(() => setTilePx(256));

describe('atlas size', () => {
  it('is the tile count times the tile side', () => {
    setTilePx(256);
    expect(atlasW()).toBe(256 * ATLAS_COLS);
    expect(atlasH()).toBe(256 * ATLAS_ROWS);
    setTilePx(128);
    expect(atlasW()).toBe(128 * ATLAS_COLS);
    expect(atlasH()).toBe(128 * ATLAS_ROWS);
  });
});

describe('grey', () => {
  it('writes an rgba string with the level in all three channels', () => {
    expect(grey(1)).toBe('rgba(255,255,255,1)');
    expect(grey(0)).toBe('rgba(0,0,0,1)');
    expect(grey(0.5, 0.25)).toBe('rgba(127,127,127,0.25)');
  });
});

describe('tile', () => {
  it('moves the origin to the tile, clips to it and draws in 0..128 units', () => {
    setTilePx(64);
    const log: string[] = [];
    let seed = 0;
    tile(recordingContext(log), ATLAS_COLS + 2, (_g, r) => {
      seed = r();
    });
    expect(log).toContain(`g.translate(${(2 * 64).toFixed(6)},${(1 * 64).toFixed(6)})`);
    expect(log).toContain(
      `g.rect(${(0).toFixed(6)},${(0).toFixed(6)},${(64).toFixed(6)},${(64).toFixed(6)})`,
    );
    expect(log).toContain(`g.scale(${(0.5).toFixed(6)},${(0.5).toFixed(6)})`);
    expect(log.indexOf('g.clip()')).toBeGreaterThan(-1);
    expect(log[0]).toBe('g.save()');
    expect(log[log.length - 1]).toBe('g.restore()');
    expect(seed).toBeGreaterThanOrEqual(0);
    expect(seed).toBeLessThan(1);
  });

  it('gives a tile the same random stream every time', () => {
    const draw = (i: number) => {
      let first = -1;
      tile(recordingContext([]), i, (_g, r) => {
        first = r();
      });
      return first;
    };
    expect(draw(5)).toBe(draw(5));
    expect(draw(5)).not.toBe(draw(6));
  });
});

describe('leaf', () => {
  it('draws the blade and a midrib, or only the blade without ribs', () => {
    const withRibs: string[] = [];
    leaf(recordingContext(withRibs), 10, 20, 0.5, 30, 8, 0.8);
    const noRibs: string[] = [];
    leaf(recordingContext(noRibs), 10, 20, 0.5, 30, 8, 0.8, false);
    expect(withRibs.filter((c) => c === 'g.stroke()')).toHaveLength(1);
    expect(noRibs.filter((c) => c === 'g.stroke()')).toHaveLength(0);
    expect(noRibs.filter((c) => c === 'g.fill()')).toHaveLength(1);
    expect(withRibs[0]).toBe('g.save()');
    expect(withRibs[withRibs.length - 1]).toBe('g.restore()');
  });
});
