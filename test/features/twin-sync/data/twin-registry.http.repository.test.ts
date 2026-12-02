import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FakeHomeScope } from '@test/core/services/home-assistant/home-scope.fake';
import { bindHomeScope } from '@/core/services/home-assistant/ha-home.utils';
import { TwinRegistryHttpRepository } from '@/features/twin-sync/data/twin-registry.http.repository';

const realFetch = globalThis.fetch;
const answer = (res: Response) => {
  globalThis.fetch = (async () => res) as typeof fetch;
};

beforeEach(() => bindHomeScope(new FakeHomeScope(null)));
afterEach(() => {
  globalThis.fetch = realFetch;
  bindHomeScope(null);
});

describe('TwinRegistryHttpRepository.fetch', () => {
  it('returns the registry', async () => {
    answer(
      Response.json({
        source: 'websocket',
        floors: [],
        areas: [{ id: 'k', name: 'Kitchen', floorId: null }],
        devices: [],
        entities: [{ id: 'light.a', deviceId: null, areaId: 'k', disabled: false, hidden: false, category: null }],
      }),
    );
    const r = await new TwinRegistryHttpRepository().fetch();
    expect(r.source).toBe('websocket');
    expect(r.entities[0].areaId).toBe('k');
  });

  it('throws the text the server sent, or the status', async () => {
    answer(Response.json({ error: 'Home Assistant is away' }, { status: 502 }));
    await expect(new TwinRegistryHttpRepository().fetch()).rejects.toThrow('Home Assistant is away');
    answer(new Response('nope', { status: 500 }));
    await expect(new TwinRegistryHttpRepository().fetch()).rejects.toThrow('HTTP 500');
  });

  it('throws a sentence when the answer is not a registry', async () => {
    answer(Response.json({ areas: 'x' }));
    await expect(new TwinRegistryHttpRepository().fetch()).rejects.toThrow('The server sent a registry this page cannot read.');
  });
});
