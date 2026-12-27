import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CROSS_SITE, routeRequest } from '@test/app/api/route.harness';
import { FakeSocket } from '@test/features/time-machine/data/ha-socket.harness';

const REGISTRIES: Record<string, unknown> = {
  'config/floor_registry/list': [{ floor_id: 'g', name: 'Ground', level: 0 }],
  'config/area_registry/list': [{ area_id: 'kitchen', name: 'Kitchen', floor_id: 'g' }],
  'config/device_registry/list': [
    { id: 'd1', name: 'Lamp', area_id: 'kitchen', disabled_by: null },
  ],
  'config/entity_registry/list': [{ entity_id: 'light.lamp', device_id: 'd1', area_id: null }],
};

/** A fresh route (and container, so a fresh gateway cache) per test, on a fake Home Assistant websocket. */
async function route() {
  vi.resetModules();
  vi.stubGlobal('WebSocket', FakeSocket);
  return import('@/app/api/ha/registry/route');
}

beforeEach(() => {
  vi.stubEnv('HA_URL', 'http://ha.local:8123');
  vi.stubEnv('HA_TOKEN', 'secret-token');
  vi.stubEnv('DOSHY_HA_SHARED_WS', 'off'); // one socket per command: the fake answers each one by itself
  FakeSocket.reset();
  FakeSocket.reply = (m) => REGISTRIES[String(m.type)] ?? { error: true };
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('GET /api/ha/registry', () => {
  it('is a node route that is never cached', async () => {
    const mod = await route();
    expect([mod.runtime, mod.dynamic]).toEqual(['nodejs', 'force-dynamic']);
  });

  it('answers the floors, areas, devices and entities, and asks nothing but the four read commands', async () => {
    const res = await (await route()).GET(routeRequest('/api/ha/registry'));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const body = await res.json();
    expect(body).toMatchObject({
      source: 'websocket',
      floors: [{ id: 'g', name: 'Ground', level: 0 }],
      areas: [{ id: 'kitchen', name: 'Kitchen', floorId: 'g' }],
      devices: [{ id: 'd1', name: 'Lamp', areaId: 'kitchen', disabled: false }],
      entities: [{ id: 'light.lamp', deviceId: 'd1', disabled: false }],
    });
    expect(
      FakeSocket.commands()
        .map((c) => c.type)
        .sort(),
    ).toEqual(Object.keys(REGISTRIES).sort());
  });

  it('keeps working on a Home Assistant without floors', async () => {
    FakeSocket.reply = (m) =>
      m.type === 'config/floor_registry/list'
        ? { error: true }
        : (REGISTRIES[String(m.type)] ?? { error: true });
    const body = await (await (await route()).GET(routeRequest('/api/ha/registry'))).json();
    expect(body.source).toBe('websocket');
    expect(body.floors).toEqual([]);
    expect(body.areas).toHaveLength(1);
  });

  it('falls back to the template API for a token that may not read the registries', async () => {
    FakeSocket.reply = () => ({ error: true });
    const sent: string[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      sent.push(`${url}`);
      expect(String((init?.headers as Record<string, string>).Authorization)).toBe(
        'Bearer secret-token',
      );
      return Response.json({
        floors: [{ id: 'g', name: 'Ground' }],
        areas: [{ id: 'kitchen', name: 'Kitchen', floor: 'g', entities: ['light.lamp'] }],
      });
    });
    const body = await (await (await route()).GET(routeRequest('/api/ha/registry'))).json();
    expect(sent).toEqual(['http://ha.local:8123/api/template']);
    expect(body).toMatchObject({
      source: 'template',
      devices: [],
      entities: [{ id: 'light.lamp', areaId: 'kitchen' }],
    });
  });

  it('answers 502 with a plain sentence when nothing answers', async () => {
    FakeSocket.reply = () => ({ error: true });
    vi.stubGlobal('fetch', async () => new Response('no', { status: 500 }));
    const res = await (await route()).GET(routeRequest('/api/ha/registry'));
    expect(res.status).toBe(502);
    expect((await res.json()).error).toMatch(/areas/);
  });

  it('refuses a cross-site request', async () => {
    const res = await (
      await route()
    ).GET(routeRequest('/api/ha/registry', { headers: CROSS_SITE }));
    expect(res.status).toBe(403);
    expect(FakeSocket.opened).toHaveLength(0);
  });

  it('never sends the token to the browser', async () => {
    const res = await (await route()).GET(routeRequest('/api/ha/registry'));
    expect(JSON.stringify(await res.json())).not.toContain('secret-token');
  });
});
