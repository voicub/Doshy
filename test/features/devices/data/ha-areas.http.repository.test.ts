import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FakeHomeScope } from '@test/core/services/home-assistant/home-scope.fake';
import { bindHomeScope } from '@/core/services/home-assistant/ha-home.utils';
import { HaAreasHttpRepository } from '@/features/devices/data/ha-areas.http.repository';

const realFetch = globalThis.fetch;
const answer = (res: Response) => {
  globalThis.fetch = (async () => res) as typeof fetch;
};

beforeEach(() => bindHomeScope(new FakeHomeScope(null)));
afterEach(() => {
  globalThis.fetch = realFetch;
  bindHomeScope(null);
});

describe('HaAreasHttpRepository.fetch', () => {
  it('returns the areas and the entity map', async () => {
    answer(Response.json({ areas: [{ id: 'kitchen', name: 'Kitchen' }], entityArea: { 'light.a': 'kitchen', 'light.b': null } }));
    expect(await new HaAreasHttpRepository().fetch()).toEqual({
      areas: [{ id: 'kitchen', name: 'Kitchen' }],
      entityArea: { 'light.a': 'kitchen', 'light.b': null },
    });
  });

  it('throws the text the server sent on an error status', async () => {
    answer(Response.json({ error: 'Home Assistant is away' }, { status: 502 }));
    await expect(new HaAreasHttpRepository().fetch()).rejects.toThrow('Home Assistant is away');
  });

  it('throws the status when the server sent no text', async () => {
    answer(new Response('nope', { status: 500 }));
    await expect(new HaAreasHttpRepository().fetch()).rejects.toThrow('HTTP 500');
  });

  it('throws a sentence when the list has an unexpected shape', async () => {
    answer(Response.json({ areas: 'x' }));
    await expect(new HaAreasHttpRepository().fetch()).rejects.toThrow('The server sent an area list this page cannot read.');
  });
});
