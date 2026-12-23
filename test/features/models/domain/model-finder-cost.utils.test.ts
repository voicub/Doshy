import { describe, expect, it } from 'vitest';
import { importCost, pictureNote } from '@/features/models/domain/model-finder-cost.utils';
import { makeHit } from '@test/features/models/domain/finder-hit.fixture';

describe('importCost', () => {
  it('is Light for a small model with a few 1024 px pictures at Standard', () => {
    const c = importCost(makeHit({ faces: 8000, textures: 3, textureMax: 1024 }), 'standard');
    expect(c.level).toBe('light');
    expect(c.label).toBe('Light');
    expect(c.text).toBe('After import: about 8k triangles, 16 MB of pictures');
  });

  it('caps triangles and pictures at the chosen detail', () => {
    const hit = makeHit({ faces: 90_000, textures: 9, textureMax: 4096 });
    expect(importCost(hit, 'light').level).toBe('light');
    expect(importCost(hit, 'light').text).toContain('about 4k triangles');
    expect(importCost(hit, 'high').level).toBe('heavy');
  });

  it('is Heavy when the pictures alone are too much', () => {
    const c = importCost(makeHit({ faces: 3000, textures: 6, textureMax: 2048 }), 'high');
    expect(c.level).toBe('heavy');
  });

  it('goes by triangles alone when the pictures are not known', () => {
    const c = importCost(makeHit({ faces: 5000, textures: null, textureMax: null }), 'standard');
    expect(c.level).toBe('light');
    expect(c.text).toBe('After import: about 5k triangles');
  });
});

describe('pictureNote', () => {
  it('says how many pictures and how big', () => {
    expect(pictureNote({ textures: 3, textureMax: 2048 })).toBe('3 pictures up to 2048 px');
    expect(pictureNote({ textures: 1, textureMax: null })).toBe('1 picture');
    expect(pictureNote({ textures: 0, textureMax: null })).toBe('No pictures (plain colours)');
    expect(pictureNote({ textures: null, textureMax: null })).toBeNull();
  });
});
