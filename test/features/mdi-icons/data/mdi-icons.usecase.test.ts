import { beforeEach, describe, expect, it } from 'vitest';
import { HttpService } from '@/core/services/http/http.service';
import { MdiIconsUseCase } from '@/features/mdi-icons/data/mdi-icons.usecase';
import { ICON_CACHE } from '@/features/mdi-icons/domain/mdi-icons.constants';
import { MdiError } from '@/features/mdi-icons/domain/mdi-icons.errors';
import { gateFor } from '@/features/guests/domain/guest-only.utils';
import { FakeLoggerService } from '@test/core/services/logger/logger.service.fake';
import { FakeMdiIconifyGateway } from '@test/features/mdi-icons/domain/mdi-iconify.gateway.fake';
import { makeMdiIcon } from '@test/features/mdi-icons/domain/mdi-icon.fixture';

const request = (headers?: HeadersInit) =>
  new Request('http://doshy.local/api/icons/mdi/lamp', { headers: { host: 'doshy.local', ...headers } });

describe('MdiIconsUseCase', () => {
  let gateway: FakeMdiIconifyGateway;
  let logger: FakeLoggerService;
  let icons: MdiIconsUseCase;

  beforeEach(() => {
    gateway = new FakeMdiIconifyGateway();
    logger = new FakeLoggerService();
    icons = new MdiIconsUseCase(gateway, new HttpService(), logger);
  });

  describe('gate', () => {
    it.each(['0', 'off', 'FALSE', ' no '])(
      'refuses with 403 and the reason when external data is switched off (%j)',
      async (off) => {
        const res = icons.gate(request(), { DOSHY_EXTERNAL_DATA: off });
        expect(res?.status).toBe(403);
        expect(await res?.json()).toMatchObject({ code: 'off' });
        expect(res?.headers.get('cache-control')).toBe('no-store');
      },
    );

    it('says there is nothing here in a guest-only copy, before anything else', () => {
      expect(icons.gate(request(), { DOSHY_GUEST_ONLY: '1' })?.status).toBe(404);
      expect(gateFor('/api/icons/mdi/lamp', true)).toBe('block');
      expect(gateFor('/api/icons/mdi?names=lamp', true)).toBe('block');
      expect(gateFor('/api/icons/search', true)).toBe('block');
    });

    it('lets an ordinary same-origin request through', () => {
      expect(icons.gate(request(), {})).toBeNull();
    });

    it('refuses cross-site requests', () => {
      expect(icons.gate(request({ 'sec-fetch-site': 'cross-site' }), {})?.status).toBe(403);
      expect(icons.gate(request({ origin: 'http://outside.test' }), {})?.status).toBe(403);
    });

    it('slows down a browser that asks more than 300 times a minute', async () => {
      const statuses = Array.from({ length: 301 }, () =>
        icons.gate(request({ 'sec-fetch-site': 'same-origin' }), {}),
      );
      expect(statuses.slice(0, 300).every((r) => r === null)).toBe(true);
      expect(statuses[300]?.status).toBe(429);
      expect(await statuses[300]?.json()).toMatchObject({ code: 'slow_down' });
    });
  });

  describe('failure', () => {
    it('shows only the plain sentence of an MdiError, marking an unreachable service offline', async () => {
      const res = icons.failure(new MdiError(503, 'Icons are offline.'));
      expect(res.status).toBe(503);
      expect(await res.json()).toEqual({ error: 'Icons are offline.', code: 'offline' });
      const slow = icons.failure(new MdiError(429, 'Slow down.'));
      expect(await slow.json()).toEqual({ error: 'Slow down.', code: 'failed' });
    });

    it('leaks nothing of an unexpected error and logs it for the operator', async () => {
      const res = icons.failure(new Error('ECONNRESET at 10.0.0.2'));
      expect(res.status).toBe(500);
      expect(await res.json()).toEqual({ error: 'Something went wrong fetching icons.', code: 'failed' });
      expect(logger.of('error')[0].message).toContain('ECONNRESET');
    });
  });

  describe('icons', () => {
    it('asks the gateway for the drawings and for a search', async () => {
      expect(await icons.get(['lamp', 'nope'])).toEqual({ lamp: makeMdiIcon() });
      expect(await icons.search('lamp', 1)).toEqual(['lamp']);
      expect(gateway.callsTo('get')).toHaveLength(1);
    });

    it('lets the gateway failure through for the route to shape', async () => {
      gateway.failNext('get', new MdiError(503, 'offline'));
      await expect(icons.get(['lamp'])).rejects.toBeInstanceOf(MdiError);
    });
  });

  it('keeps icons private to the browser for a day', () => {
    expect(ICON_CACHE['cache-control']).toMatch(/^private, max-age=86400/);
  });
});
