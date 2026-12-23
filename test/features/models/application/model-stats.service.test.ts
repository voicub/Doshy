import { describe, expect, it } from 'vitest';
import { ModelStatsService } from '@/features/models/application/model-stats.service';
import { FakeModelStore } from '@test/features/models/domain/model-store.fake';
import { makeStoredModel } from '@test/features/models/domain/stored-model.fixture';
import { glb } from '@test/features/models/domain/model-files.fixture';

const bufferOf = (u8: Uint8Array): ArrayBuffer => u8.slice().buffer;

function setup() {
  const models = new FakeModelStore();
  return { models, service: new ModelStatsService(models) };
}

describe('ModelStatsService', () => {
  it('reads the cost of a stored model from its file', async () => {
    const { models, service } = setup();
    models.files.set('m_1', makeStoredModel({ buf: bufferOf(glb()) }));

    expect(await service.stats('m_1')).toMatchObject({
      triangles: 1,
      drawCalls: 1,
      farTriangles: null,
    });
  });

  it('reads each file once however often it is asked, until it is forgotten', async () => {
    const { models, service } = setup();
    models.files.set('m_1', makeStoredModel({ buf: bufferOf(glb()) }));

    const [a, b] = await Promise.all([service.stats('m_1'), service.stats('m_1')]);
    await service.stats('m_1');

    expect(a).toEqual(b);
    expect(models.callsTo('get').length).toBeLessThanOrEqual(2); // the two parallel asks may both read, later ones never
    const reads = models.callsTo('get').length;
    service.forget('m_1');
    await service.stats('m_1');
    expect(models.callsTo('get')).toHaveLength(reads + 1);
  });

  it('is null for a model this device does not have, and does not remember that', async () => {
    const { models, service } = setup();

    expect(await service.stats('m_1')).toBeNull();

    models.files.set('m_1', makeStoredModel({ buf: bufferOf(glb()) }));
    expect(await service.stats('m_1')).not.toBeNull();
  });

  it('is null for a file that is not a GLB, and for a store that fails', async () => {
    const { models, service } = setup();
    models.files.set('m_1', makeStoredModel({ ext: 'gltf' })); // three marker bytes

    expect(await service.stats('m_1')).toBeNull();

    models.failNext('get');
    expect(await service.stats('m_2')).toBeNull();
  });
});
