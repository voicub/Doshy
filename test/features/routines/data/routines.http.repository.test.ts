import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RoutinesHttpRepository } from '@/features/routines/data/routines.http.repository';

const wire = { from: 1, to: 2, days: 21, zone: 'Europe/Bucharest', lat: null, lon: null, entities: { 'light.a': [[5, 'on']] }, covers: null };

describe('RoutinesHttpRepository', () => {
  const calls: { url: string; init: RequestInit | undefined }[] = [];
  let answer: () => Response | Promise<Response>;

  beforeEach(() => {
    calls.length = 0;
    answer = () => Response.json(wire);
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return answer();
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('asks the route for the devices and days and returns the checked wire', async () => {
    const out = await new RoutinesHttpRepository().load(['light.a', 'light.b'], 21, { fresh: false });
    expect(calls[0].url).toBe('/api/ha/routines?entities=light.a%2Clight.b&days=21');
    expect(calls[0].init?.cache).toBe('no-store');
    expect(out.entities).toEqual({ 'light.a': [[5, 'on']] });
    expect(out.covers).toBeNull();
  });

  it('adds fresh=1 when asked to skip the server copy', async () => {
    await new RoutinesHttpRepository().load(['light.a'], 21, { fresh: true });
    expect(calls[0].url).toContain('&fresh=1');
  });

  it('throws the sentence of the server when it refuses', async () => {
    answer = () => Response.json({ error: 'days must be a whole number from 7 to 30' }, { status: 400 });
    await expect(new RoutinesHttpRepository().load(['light.a'], 21, { fresh: false })).rejects.toThrow('days must be a whole number from 7 to 30');
  });

  it('names the status when the server gives no sentence', async () => {
    answer = () => new Response('<html>', { status: 502 });
    await expect(new RoutinesHttpRepository().load(['light.a'], 21, { fresh: false })).rejects.toThrow('The dashboard server answered 502.');
  });

  it('says it could not read the history when the request itself fails', async () => {
    answer = () => Promise.reject(new Error('offline'));
    await expect(new RoutinesHttpRepository().load(['light.a'], 21, { fresh: false })).rejects.toThrow('Could not read the history: offline');
  });
});
