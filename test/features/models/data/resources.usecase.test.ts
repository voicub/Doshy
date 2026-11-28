import { describe, expect, it } from 'vitest';
import { SHARED_SCOPE } from '@/core/services/db/connection.utils';
import { ResourcesUseCase } from '@/features/models/data/resources.usecase';
import type { ResourceHead } from '@/features/models/domain/resource.model';
import { FakeResourcesRepository } from '@test/features/models/domain/resources.repository.fake';

const head = (over: Partial<ResourceHead> = {}): ResourceHead => ({ id: 'm_1', kind: 'model', name: 'Sofa', meta: { ext: 'glb' }, ...over });
const GLB = 'model/gltf-binary';
const notFound = expect.objectContaining({ status: 404, code: 'not_found' });

function setup() {
  const repository = new FakeResourcesRepository();
  return { repository, resources: new ResourcesUseCase(repository) };
}

describe('ResourcesUseCase', () => {
  it('keeps a file and reads it back with its details', () => {
    const { resources } = setup();

    const saved = resources.save(SHARED_SCOPE, head(), GLB, new Uint8Array([1, 2, 3]));

    expect(saved).toMatchObject({ id: 'm_1', kind: 'model', name: 'Sofa', mime: GLB, size: 3, meta: { ext: 'glb' } });
    expect(resources.info(SHARED_SCOPE, 'm_1')).toMatchObject({ id: 'm_1', size: 3 });
    expect(Array.from(resources.file(SHARED_SCOPE, 'm_1').data)).toEqual([1, 2, 3]);
  });

  it('refuses a file the repository refuses and keeps nothing', () => {
    const { resources } = setup();
    expect(() => resources.save(SHARED_SCOPE, head({ kind: 'script' }), GLB, new Uint8Array([1]))).toThrow(expect.objectContaining({ status: 400 }));
    expect(resources.list(SHARED_SCOPE, { inline: false }).resources).toEqual([]);
  });

  it('lists newest first with the totals, optionally one kind', () => {
    const { repository, resources } = setup();
    repository.put(SHARED_SCOPE, { id: 'old', kind: 'model', mime: GLB, data: new Uint8Array([1]) }, 100);
    repository.put(SHARED_SCOPE, { id: 'pic', kind: 'image', mime: 'image/png', data: new Uint8Array([1, 2]) }, 300);
    repository.put(SHARED_SCOPE, { id: 'new', kind: 'model', mime: GLB, data: new Uint8Array([1, 2, 3]) }, 200);

    const all = resources.list(SHARED_SCOPE, { inline: false });
    const models = resources.list(SHARED_SCOPE, { kind: 'model', inline: false });

    expect(all.resources.map((r) => r.id)).toEqual(['pic', 'new', 'old']);
    expect(all.totals).toMatchObject({ count: 3, bytes: 6 });
    expect(models.resources.map((r) => r.id)).toEqual(['new', 'old']);
  });

  it('answers 404 for a file that is not there, for its details, its contents and a delete', () => {
    const { resources } = setup();
    expect(() => resources.info(SHARED_SCOPE, 'nope')).toThrow(notFound);
    expect(() => resources.file(SHARED_SCOPE, 'nope')).toThrow(notFound);
    expect(() => resources.remove(SHARED_SCOPE, 'nope')).toThrow(notFound);
  });

  it('deletes a file once and then it is gone', () => {
    const { resources } = setup();
    resources.save(SHARED_SCOPE, head(), GLB, new Uint8Array([1]));

    resources.remove(SHARED_SCOPE, 'm_1');

    expect(() => resources.info(SHARED_SCOPE, 'm_1')).toThrow(notFound);
    expect(() => resources.remove(SHARED_SCOPE, 'm_1')).toThrow(notFound);
  });
});
