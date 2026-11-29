import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FLOOR_PHOTO_TYPES } from '@/features/floor-photo/domain/floor-photo.types';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import { makePixels } from '@test/features/floor-photo/domain/floor-photo.fixture';
import { FakeFloorPhotoImageService } from '@test/features/floor-photo/domain/floor-photo-image.service.fake';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

async function load() {
  vi.resetModules(); // a fresh cache per test
  const images = bindFake(FLOOR_PHOTO_TYPES.ImageService, new FakeFloorPhotoImageService());
  images.textures.set('floor-a', makePixels(4));
  return {
    images,
    ...(await import('@/features/floor-photo/application/floor-photo-textures.registry')),
  };
}

describe('floor photo textures registry', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    resetFakes();
  });

  it('reads the picture once for rooms that ask for the same set and gives each the same textures', async () => {
    const { images, acquireFloorPhoto } = await load();
    const seen: unknown[] = [];
    acquireFloorPhoto('floor-a', 4, false, (m) => seen.push(m));
    acquireFloorPhoto('floor-a', 4, false, (m) => seen.push(m));
    await vi.runAllTimersAsync();

    expect(images.callsTo('texturePixels')).toHaveLength(1);
    expect(images.callsTo('texturePixels')[0].args).toEqual(['floor-a', 4]);
    expect(seen).toHaveLength(2);
    expect(seen[0]).toBe(seen[1]);
  });

  it('calls a late room at once with the textures that are already there', async () => {
    const { acquireFloorPhoto } = await load();
    acquireFloorPhoto('floor-a', 4, false, () => undefined);
    await vi.runAllTimersAsync();
    const late = vi.fn();

    acquireFloorPhoto('floor-a', 4, false, late);

    expect(late).toHaveBeenCalledTimes(1);
  });

  it('makes a separate set for another size or with a normal map, and a normal map only when asked', async () => {
    const { images, acquireFloorPhoto } = await load();
    const flat = vi.fn();
    const relief = vi.fn();
    acquireFloorPhoto('floor-a', 4, false, flat);
    acquireFloorPhoto('floor-a', 4, true, relief);
    acquireFloorPhoto('floor-a', 8, false, () => undefined);
    await vi.runAllTimersAsync();

    expect(images.callsTo('texturePixels')).toHaveLength(3);
    expect(flat.mock.calls[0][0].normalMap).toBeUndefined();
    expect(relief.mock.calls[0][0].normalMap).toBeDefined();
    expect(flat.mock.calls[0][0].roughness).toBeGreaterThanOrEqual(0.45);
  });

  it('frees the textures when the last room gives them back, a little later', async () => {
    const { acquireFloorPhoto } = await load();
    let maps: { map: { dispose: () => void } } | undefined;
    const first = acquireFloorPhoto('floor-a', 4, false, (m) => (maps = m));
    const second = acquireFloorPhoto('floor-a', 4, false, () => undefined);
    await vi.runAllTimersAsync();
    const dispose = vi.spyOn(maps!.map, 'dispose');

    first();
    first(); // giving back twice counts once
    await vi.runAllTimersAsync();
    expect(dispose).not.toHaveBeenCalled();

    second();
    expect(dispose).not.toHaveBeenCalled(); // the room may still draw one more frame
    await vi.runAllTimersAsync();
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it('builds the set again after it was freed', async () => {
    const { images, acquireFloorPhoto } = await load();
    const release = acquireFloorPhoto('floor-a', 4, false, () => undefined);
    await vi.runAllTimersAsync();
    release();
    acquireFloorPhoto('floor-a', 4, false, () => undefined);
    await vi.runAllTimersAsync();
    expect(images.callsTo('texturePixels')).toHaveLength(2);
  });

  it('never calls back and does not remember a picture the server no longer has', async () => {
    const { images, acquireFloorPhoto } = await load();
    const onReady = vi.fn();
    acquireFloorPhoto('floor-gone', 4, false, onReady);
    await vi.runAllTimersAsync();
    acquireFloorPhoto('floor-gone', 4, false, onReady);
    await vi.runAllTimersAsync();

    expect(onReady).not.toHaveBeenCalled();
    expect(images.callsTo('texturePixels')).toHaveLength(2); // asked again: a failure is not cached
  });

  it('does not remember a decode or network failure either, so the next room tries again', async () => {
    const { images, acquireFloorPhoto } = await load();
    images.failNext('texturePixels', new Error('decode'));
    const first = vi.fn();
    acquireFloorPhoto('floor-a', 4, false, first);
    await vi.runAllTimersAsync();
    const second = vi.fn();
    acquireFloorPhoto('floor-a', 4, false, second);
    await vi.runAllTimersAsync();

    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('drops the work when every room leaves before the picture is read', async () => {
    const { images, acquireFloorPhoto } = await load();
    const release = images.holdNext('texturePixels');
    const onReady = vi.fn();
    const give = acquireFloorPhoto('floor-a', 4, false, onReady);

    give();
    release();
    await vi.runAllTimersAsync();

    expect(onReady).not.toHaveBeenCalled();
  });

  it('does not call a room that left while the set was being made', async () => {
    const { images, acquireFloorPhoto } = await load();
    const release = images.holdNext('texturePixels');
    const left = vi.fn();
    const stays = vi.fn();
    const give = acquireFloorPhoto('floor-a', 4, false, left);
    acquireFloorPhoto('floor-a', 4, false, stays);

    give();
    release();
    await vi.runAllTimersAsync();

    expect(left).not.toHaveBeenCalled();
    expect(stays).toHaveBeenCalledTimes(1);
  });
});
