import { describe, expect, it } from 'vitest';
import { cornerAzimuth, orbitRate, wallCam } from '@/features/scene3d/domain/wall-camera.utils';

describe('cornerAzimuth', () => {
  it('starts at the default isometric view and turns a quarter each corner', () => {
    expect([0, 1, 2, 3].map(cornerAzimuth)).toEqual([45, 135, 225, 315]);
  });

  it('wraps round and accepts negative corners', () => {
    expect(cornerAzimuth(4)).toBe(45);
    expect(cornerAzimuth(-1)).toBe(315);
  });
});

describe('orbitRate', () => {
  it('spreads a quarter turn over the time a slide stays', () => {
    expect(orbitRate(30)).toBe(3);
    expect(orbitRate(90)).toBe(1);
  });

  it('is still without a slide time', () => {
    expect(orbitRate(0)).toBe(0);
    expect(orbitRate(-5)).toBe(0);
  });
});

describe('wallCam', () => {
  it('asks nothing of the camera at rest', () => {
    expect(wallCam).toEqual({ rate: 0, snap: null });
  });
});
