import { describe, expect, it, vi } from 'vitest';
import { bindFake } from '@test/core/di/container.fake';
import { FakeMaterialFileRepository } from '@test/features/scene3d/domain/material-file.repository.fake';
import { SCENE3D_TYPES } from '@/features/scene3d/domain/scene3d.types';
import type { IMaterialFileRepository } from '@/features/scene3d/domain/material-file.repository.interface';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

async function load() {
  vi.resetModules(); // a fresh cache per test
  const files = bindFake<IMaterialFileRepository>(
    SCENE3D_TYPES.MaterialFileRepository,
    new FakeMaterialFileRepository(),
  );
  return {
    files: files as FakeMaterialFileRepository,
    ...(await import('@/features/scene3d/application/material-textures.runtime')),
  };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('acquireMaterial', () => {
  it('reads the stored file once for surfaces that ask while it is loading', async () => {
    const { files, acquireMaterial } = await load();
    const onReady = vi.fn();
    acquireMaterial('m1', 64, false, onReady);
    acquireMaterial('m1', 64, false, onReady);
    await settle();
    expect(files.callsTo('read')).toHaveLength(1);
  });

  it('reads again for another tier size or a normal map', async () => {
    const { files, acquireMaterial } = await load();
    acquireMaterial('m1', 64, false, vi.fn());
    acquireMaterial('m1', 128, false, vi.fn());
    acquireMaterial('m1', 64, true, vi.fn());
    await settle();
    expect(files.callsTo('read')).toHaveLength(3);
  });

  it('never calls back for a material the server no longer has, and the next surface tries again', async () => {
    const { files, acquireMaterial } = await load();
    const onReady = vi.fn();
    acquireMaterial('gone', 64, false, onReady);
    await settle();
    acquireMaterial('gone', 64, false, onReady);
    await settle();
    expect(onReady).not.toHaveBeenCalled();
    expect(files.callsTo('read')).toHaveLength(2);
  });

  it('keeps the surfaces on their colour when the transfer fails, and tries again next time', async () => {
    const { files, acquireMaterial } = await load();
    files.failNext('read', new Error('offline'));
    const onReady = vi.fn();
    acquireMaterial('m1', 64, false, onReady);
    await settle();
    acquireMaterial('m1', 64, false, onReady);
    await settle();
    expect(onReady).not.toHaveBeenCalled();
    expect(files.callsTo('read')).toHaveLength(2);
  });

  it('gives the textures back once: a second release does nothing', async () => {
    const { acquireMaterial } = await load();
    const release = acquireMaterial('m1', 64, false, vi.fn());
    release();
    expect(() => release()).not.toThrow();
  });

  it('stops asking a surface that left before the file arrived', async () => {
    const { files, acquireMaterial } = await load();
    const hold = files.holdNext('read');
    const onReady = vi.fn();
    const release = acquireMaterial('m1', 64, false, onReady);
    release();
    hold();
    await settle();
    expect(onReady).not.toHaveBeenCalled();
  });
});

describe('setMaterialKey', () => {
  it('names the shared wall material of a loaded set', async () => {
    const { setMaterialKey } = await load();
    expect(setMaterialKey(7)).toBe('mat|7');
  });
});
