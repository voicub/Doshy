import { describe, expect, it } from 'vitest';
import { homePlace } from '@/core/services/home-assistant/ha-place.utils';
import type { HaFetch } from '@/core/services/home-assistant/ha-call.utils';

const answering =
  (res: () => Response | Promise<Response>): HaFetch =>
  async (path) => {
    expect(path).toBe('config');
    return res();
  };
const NONE = { zone: null, lat: null, lon: null };

describe('homePlace', () => {
  it('reads the time zone and the place from the config', async () => {
    const place = await homePlace(
      answering(() =>
        Response.json({ time_zone: 'Europe/Bucharest', latitude: 44.43, longitude: 26.1 }),
      ),
    );
    expect(place).toEqual({ zone: 'Europe/Bucharest', lat: 44.43, lon: 26.1 });
  });

  it('keeps null for what is missing or not a number', async () => {
    const place = await homePlace(
      answering(() => Response.json({ time_zone: 5, latitude: 'x', longitude: null })),
    );
    expect(place).toEqual(NONE);
  });

  it('gives nulls when Home Assistant refuses, answers nonsense or cannot be asked', async () => {
    expect(await homePlace(answering(() => new Response('no', { status: 500 })))).toEqual(NONE);
    expect(await homePlace(answering(() => Response.json([1])))).toEqual(NONE);
    expect(await homePlace(async () => Promise.reject(new Error('offline')))).toEqual(NONE);
  });
});
