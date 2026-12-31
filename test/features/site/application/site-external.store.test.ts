import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bindFake, resetFakes } from '@test/core/di/container.fake';
import { sitePlanSettings } from '@test/features/site/domain/site-data.fixture';
import {
  makeOvertureAnswer,
  makeTerrainAnswer,
} from '@test/features/site/domain/site-external.fixture';
import { FakeSiteExternalClient } from '@test/features/site/domain/site-external.http.repository.fake';
import type { ISiteExternalClient } from '@/features/site/domain/site-external.http.repository.interface';
import { siteOf } from '@/features/site/domain/site.model';
import { SITE_TYPES } from '@/features/site/domain/site.types';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const HOME = { center: { lat: 48.1, lon: 11.5 }, radius: 250 };
const WANTS_BOTH = siteOf(sitePlanSettings({ terrainFrom: 'high', buildingData: undefined }));
const WANTS_NONE = siteOf(sitePlanSettings());

async function load() {
  vi.resetModules();
  const client = bindFake<ISiteExternalClient>(
    SITE_TYPES.ExternalClient,
    new FakeSiteExternalClient(),
  ) as FakeSiteExternalClient;
  return { client, ...(await import('@/features/site/application/site-external.store')) };
}
const flush = () => vi.advanceTimersByTimeAsync(0);

describe('site external store', () => {
  beforeEach(() => {
    resetFakes();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('is idle for a source the site does not want, and asks for nothing', async () => {
    const { client, externalOutcomes, startExternal } = await load();
    startExternal(WANTS_NONE, HOME, false, vi.fn());
    await flush();
    expect(externalOutcomes(WANTS_NONE, HOME)).toEqual({
      terrain: { state: 'idle' },
      overture: { state: 'idle' },
    });
    expect(client.calls).toHaveLength(0);
  });

  it('is loading until the answers arrive, then holds them and tells the caller each time', async () => {
    const { client, externalOutcomes, startExternal } = await load();
    const done = vi.fn();
    const releaseTerrain = client.holdNext('terrain');
    startExternal(WANTS_BOTH, HOME, false, done);
    await flush();
    expect(externalOutcomes(WANTS_BOTH, HOME)).toMatchObject({
      terrain: { state: 'loading' },
      overture: { state: 'ok' },
    });
    expect(done).toHaveBeenCalledTimes(1);
    releaseTerrain();
    await flush();
    expect(externalOutcomes(WANTS_BOTH, HOME)).toMatchObject({
      terrain: { state: 'ok', value: makeTerrainAnswer() },
      overture: { state: 'ok', value: makeOvertureAnswer() },
    });
    expect(done).toHaveBeenCalledTimes(2);
  });

  it('hands out the same loading object every time, so a poll does not rebuild the scene', async () => {
    const { client, externalOutcomes, startExternal } = await load();
    client.holdNext('terrain');
    client.holdNext('overture');
    startExternal(WANTS_BOTH, HOME, false, vi.fn());
    await flush();
    expect(externalOutcomes(WANTS_BOTH, HOME).terrain).toBe(
      externalOutcomes(WANTS_BOTH, HOME).terrain,
    );
    expect(externalOutcomes(WANTS_BOTH, HOME).overture).toBe(
      externalOutcomes(WANTS_BOTH, HOME).overture,
    );
  });

  it('keeps a failed answer, flagged when the server has third-party downloads switched off, and does not ask again by itself', async () => {
    const { client, externalOutcomes, startExternal } = await load();
    client.terrainOutcome = { state: 'failed', disabled: true, message: 'Downloads are off.' };
    client.overtureOutcome = { state: 'failed', disabled: false };
    startExternal(WANTS_BOTH, HOME, false, vi.fn());
    await flush();
    expect(externalOutcomes(WANTS_BOTH, HOME)).toEqual({
      terrain: { state: 'failed', disabled: true, message: 'Downloads are off.' },
      overture: { state: 'failed', disabled: false },
    });
    startExternal(WANTS_BOTH, HOME, false, vi.fn());
    await vi.advanceTimersByTimeAsync(2000);
    expect(client.calls).toHaveLength(2);
  });

  it('asks again after a forced refresh', async () => {
    const { client, startExternal } = await load();
    startExternal(WANTS_BOTH, HOME, false, vi.fn());
    await flush();
    startExternal(WANTS_BOTH, HOME, true, vi.fn());
    await flush();
    expect(client.callsTo('terrain')).toHaveLength(2);
    expect(client.callsTo('overture')).toHaveLength(2);
  });

  it('rounds the radius up to 50 m and asks for the ground grid of the graphics tier', async () => {
    const { client, startExternal } = await load();
    startExternal(WANTS_BOTH, { ...HOME, radius: 251 }, false, vi.fn());
    await flush();
    const [lat, lon, radius, n] = client.callsTo('terrain')[0].args;
    expect([lat, lon, radius]).toEqual([48.1, 11.5, 300]);
    expect(Number.isInteger(n) && (n as number) % 2 === 1).toBe(true);
    expect(client.callsTo('overture')[0].args.slice(0, 3)).toEqual([48.1, 11.5, 300]);
  });

  it('asks the first time at once and waits for the slider when only the radius changes', async () => {
    const { client, startExternal } = await load();
    startExternal(WANTS_BOTH, HOME, false, vi.fn());
    await flush();
    expect(client.callsTo('overture')).toHaveLength(1);
    startExternal(WANTS_BOTH, { ...HOME, radius: 400 }, false, vi.fn());
    await vi.advanceTimersByTimeAsync(499);
    expect(client.callsTo('overture')).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(client.callsTo('overture')).toHaveLength(2);
    expect(client.callsTo('overture')[1].args[2]).toBe(400);
  });

  it('ignores an answer that arrives after the surroundings were switched off', async () => {
    const { client, cancelExternal, externalOutcomes, startExternal } = await load();
    const done = vi.fn();
    const release = client.holdNext('terrain');
    startExternal(WANTS_BOTH, HOME, false, done);
    await flush();
    done.mockClear();
    cancelExternal();
    release();
    await flush();
    expect(done).not.toHaveBeenCalled();
    expect(externalOutcomes(WANTS_BOTH, HOME).terrain).toEqual({ state: 'loading' });
  });

  it('forgets the finished answers when its owner goes away', async () => {
    const { externalOutcomes, resetExternal, startExternal } = await load();
    startExternal(WANTS_BOTH, HOME, false, vi.fn());
    await flush();
    expect(externalOutcomes(WANTS_BOTH, HOME).terrain.state).toBe('ok');
    resetExternal();
    expect(externalOutcomes(WANTS_BOTH, HOME)).toMatchObject({
      terrain: { state: 'loading' },
      overture: { state: 'loading' },
    });
  });
});
