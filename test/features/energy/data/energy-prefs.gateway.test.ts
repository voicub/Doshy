import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';
import type { Socket } from '@/core/services/home-assistant/ha-ws-command.utils';

const MAIN: HaHome = { id: 'main', baseUrl: 'http://ha.local:8123', token: 'SECRET' };

const PREFS = {
  energy_sources: [
    { type: 'solar', stat_energy_from: 'sensor.pv_total' },
    { type: 'grid', flow_from: [{ stat_energy_from: 'sensor.grid_in', number_energy_price: 0.27 }], power: [{ stat_rate: 'sensor.grid_w' }] },
  ],
};

/** A WebSocket to Home Assistant that authenticates and answers `energy/get_prefs` with `FakeSocket.reply`. */
class FakeSocket implements Socket {
  static reply: (msg: Record<string, unknown>) => Record<string, unknown> = () => ({ id: 1, type: 'result', success: true, result: PREFS });
  static opened: FakeSocket[] = [];
  sent: Record<string, unknown>[] = [];
  onmessage: Socket['onmessage'] = null;
  onerror: Socket['onerror'] = null;
  onclose: Socket['onclose'] = null;
  constructor(readonly url: string) {
    FakeSocket.opened.push(this);
    queueMicrotask(() => this.say({ type: 'auth_required' }));
  }
  say(m: unknown) {
    this.onmessage?.({ data: JSON.stringify(m) });
  }
  send(d: string) {
    const m = JSON.parse(d) as Record<string, unknown>;
    this.sent.push(m);
    this.say(m.type === 'auth' ? { type: 'auth_ok' } : FakeSocket.reply(m));
  }
  close() {}
}

beforeEach(() => {
  vi.stubEnv('DOSHY_HA_SHARED_WS', 'off'); // these tests count the sockets: one per read
});

afterEach(() => {
  FakeSocket.opened = [];
  FakeSocket.reply = () => ({ id: 1, type: 'result', success: true, result: PREFS });
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('readEnergyPrefs', () => {
  it('authenticates, asks energy/get_prefs and shapes the answer', async () => {
    const { readEnergyPrefs } = await import('@/features/energy/data/energy-prefs.gateway');
    const guess = await readEnergyPrefs(MAIN.baseUrl, MAIN.token, FakeSocket);
    expect(guess).toEqual({ solarKwh: 'sensor.pv_total', importKwh: 'sensor.grid_in', fixedPrice: 0.27, grid: 'sensor.grid_w' });
    expect(FakeSocket.opened[0].url).toBe('ws://ha.local:8123/api/websocket');
    expect(FakeSocket.opened[0].sent).toEqual([{ type: 'auth', access_token: 'SECRET' }, { id: 1, type: 'energy/get_prefs' }]);
  });

  it('rejects with the plain sentence when Home Assistant refuses the command', async () => {
    FakeSocket.reply = () => ({ id: 1, type: 'result', success: false, error: { code: 'not_found', message: 'internal detail' } });
    const { readEnergyPrefs } = await import('@/features/energy/data/energy-prefs.gateway');
    await expect(readEnergyPrefs(MAIN.baseUrl, MAIN.token, FakeSocket)).rejects.toThrow('Home Assistant could not read its energy setup');
  });
});

describe('EnergyPrefsGateway', () => {
  async function load() {
    vi.stubGlobal('WebSocket', FakeSocket);
    return (await import('@/features/energy/data/energy-prefs.gateway')).EnergyPrefsGateway;
  }

  it('keeps the answer of a home for a minute, so browsers asking together open one socket', async () => {
    const Gateway = await load();
    const gateway = new Gateway();
    const [a, b] = await Promise.all([gateway.read(MAIN), gateway.read(MAIN)]);
    expect(a).toEqual(b);
    expect(FakeSocket.opened).toHaveLength(1);
    await gateway.read(MAIN);
    expect(FakeSocket.opened).toHaveLength(1);
  });

});
