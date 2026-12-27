import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHome, parseNewHome } from '@/core/services/home-assistant/ha-connections.utils';
import * as mirror from '@/core/services/home-assistant/ha-state-mirror.utils';
import { CurtainHomeGateway } from '@/features/appliances/data/curtain-home.gateway';
import { FakeDatabaseService } from '@test/core/services/db/database.service.fake';
import { tempDb } from '@test/core/services/db/test-db.harness';
import { FakeHaServer, TestHomeAssistantService } from './curtain-automation.harness';

describe('CurtainHomeGateway', () => {
  const opened: { cleanup: () => void }[] = [];
  afterEach(() => {
    opened.splice(0).forEach((t) => t.cleanup());
    vi.unstubAllEnvs();
  });
  function open(covers?: Record<string, string>) {
    const temp = tempDb();
    opened.push(temp);
    const h = new FakeHaServer(covers);
    const ha = new TestHomeAssistantService(h);
    return { ...temp, h, ha, gateway: new CurtainHomeGateway(new FakeDatabaseService(temp.db), ha) };
  }
  const withMainHome = () => {
    vi.stubEnv('HA_URL', 'http://ha.test:8123');
    vi.stubEnv('HA_TOKEN', 'token');
  };
  const withoutMainHome = () => {
    vi.stubEnv('HA_URL', '');
    vi.stubEnv('HA_TOKEN', '');
  };

  it('knows whether the built-in home is set up, and whether there is any home at all', () => {
    const { gateway, db } = open();
    withoutMainHome();
    expect(gateway.hasMainHome()).toBe(false);
    expect(gateway.configured()).toBe(false);
    createHome(db, parseNewHome({ name: 'Holiday', url: 'http://127.0.0.1:9', token: 'tok-aaaa-1111' }));
    expect(gateway.hasMainHome()).toBe(false);
    expect(gateway.configured()).toBe(true);
    withMainHome();
    expect(gateway.hasMainHome()).toBe(true);
  });

  it('connects to nothing for the main home when it is not set up', () => {
    const { gateway } = open();
    withoutMainHome();
    expect(gateway.connect(1)).toBeNull();
  });

  it("connects to the home the plan shows: the main home, or the extra home it is linked to", () => {
    const { gateway, db, ha } = open();
    withMainHome();
    gateway.connect(1);
    const extra = createHome(db, parseNewHome({ name: 'Holiday', url: 'http://127.0.0.1:9', token: 'tok-aaaa-1111' }));
    db.prepare('UPDATE dashboards SET ha_connection = ? WHERE id = 1').run(extra.id);
    gateway.connect(1);
    expect(ha.homes).toEqual(['main', extra.id]);
  });

  it('reads a few entities one by one and a missing one is just absent', async () => {
    const { gateway, h } = open({ 'cover.blind': 'open' });
    withMainHome();
    const seen = await gateway.connect(1)!.read(['sun.sun', 'cover.blind', 'cover.nothing']);
    expect([...seen.keys()].sort()).toEqual(['cover.blind', 'sun.sun']);
    expect(seen.get('cover.blind')).toEqual({ state: 'open', attributes: { current_position: 100 } });
    expect(h.calls.map((c) => c.path).sort()).toEqual(['states/cover.blind', 'states/cover.nothing', 'states/sun.sun']);
  });

  it('reads the live copy a page keeps and asks Home Assistant nothing, while there is one', async () => {
    const { gateway, h } = open({ 'cover.blind': 'open' });
    withMainHome();
    const live = [
      { entity_id: 'sun.sun', state: 'above_horizon', attributes: { elevation: 31 } },
      { entity_id: 'cover.blind', state: 'closed', attributes: { current_position: 0 } },
      { entity_id: 'light.other', state: 'on', attributes: {} },
    ];
    vi.spyOn(mirror, 'peekLiveStates').mockReturnValue({ list: live, version: 1, syncedAt: 1 });
    const seen = await gateway.connect(1)!.read(['sun.sun', 'cover.blind', 'cover.nothing']);
    expect([...seen.keys()].sort()).toEqual(['cover.blind', 'sun.sun']);
    expect(seen.get('cover.blind')).toEqual({ state: 'closed', attributes: { current_position: 0 } });
    expect(h.calls).toEqual([]);
  });

  it('takes the whole list once when many entities are wanted', async () => {
    const covers = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`cover.c${i}`, 'open']));
    const { gateway, h } = open(covers);
    withMainHome();
    const seen = await gateway.connect(1)!.read(Object.keys(covers));
    expect(seen.size).toBe(10);
    expect(h.calls.map((c) => c.path)).toEqual(['states']);
  });

  it('refuses an answer that is not what Home Assistant sends', async () => {
    const { gateway, h } = open();
    withMainHome();
    h.override = async () => new Response('boom', { status: 500 });
    await expect(gateway.connect(1)!.read(['sun.sun'])).rejects.toThrow('Home Assistant HTTP 500');
    h.override = async () => Response.json({ entity_id: 'sun.other', state: 'x', attributes: {} });
    await expect(gateway.connect(1)!.read(['sun.sun'])).rejects.toThrow('something unexpected');
    h.override = async () => Response.json({ not: 'a list' });
    await expect(gateway.connect(1)!.read(Array.from({ length: 9 }, (_, i) => `cover.c${i}`))).rejects.toThrow('something unexpected');
  });

  it('sends only cover.close_cover and cover.open_cover for the entity, through the service allowlist', async () => {
    const { gateway, h } = open({ 'cover.blind': 'open' });
    withMainHome();
    const link = gateway.connect(1)!;
    expect(await link.command('close', 'cover.blind')).toEqual({ ok: true });
    expect(await link.command('open', 'cover.blind')).toEqual({ ok: true });
    expect(h.services()).toEqual(['services/cover/close_cover cover.blind', 'services/cover/open_cover cover.blind']);
  });

  it('sends nothing for an entity that is not a cover', async () => {
    const { gateway, h } = open();
    withMainHome();
    const r = await gateway.connect(1)!.command('close', 'light.kitchen');
    expect(r.ok).toBe(false);
    expect(h.services()).toEqual([]);
  });
});
