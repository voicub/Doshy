import { describe, expect, it } from 'vitest';
import { FakeHomeAssistantService, MAIN_HA_HOME } from '@test/core/services/home-assistant/home-assistant.service.fake';
import { RoutinesGateway } from '@/features/routines/data/routines.gateway';
import { parseRoutines } from '@/features/routines/domain/routines-wire.utils';

const FROM = Date.UTC(2026, 10, 1);
const hist = (id: string, rows: [string, string][]) => rows.map(([t, state]) => ({ entity_id: id, state, last_updated: t }));
const config = (at: string) => ({ trigger: [{ platform: 'time', at }], action: [{ service: 'light.turn_off', entity_id: 'light.hall' }] });

/** A Home Assistant with the history of one light, its config and two automations (one on, one off). It records every call. */
function setup(opts: { admin?: boolean } = {}) {
  const { admin = true } = opts;
  const ha = new FakeHomeAssistantService();
  const sent: { method: string; path: string }[] = [];
  ha.fetch = async (path, init) => {
    sent.push({ method: init?.method ?? 'GET', path });
    if (path.startsWith('history/')) return Response.json([hist('light.hall', [['2026-11-01T22:00:00Z', 'on'], ['2026-11-01T23:10:00Z', 'off']])]);
    if (path === 'config') return Response.json({ time_zone: 'Europe/Bucharest', latitude: 44.43, longitude: 26.1 });
    if (path === 'states')
      return Response.json([
        { entity_id: 'light.hall', state: 'on', attributes: {} },
        { entity_id: 'automation.night', state: 'on', attributes: { id: 'night' } },
        { entity_id: 'automation.old', state: 'off', attributes: { id: 'old' } },
      ]);
    if (path.startsWith('config/automation/config/')) return admin ? Response.json(config('23:15:00')) : new Response('no', { status: 403 });
    return Response.json([]);
  };
  return { ha, gateway: new RoutinesGateway(ha), sent };
}

describe('RoutinesGateway', () => {
  it('asks for history, the home place and the switched-on automations, all read-only', async () => {
    const { gateway, sent, ha } = setup();
    const wire = await gateway.load(MAIN_HA_HOME, ['light.hall'], 14, FROM);
    expect(ha.callsTo('fetchOf')[0].args).toEqual([MAIN_HA_HOME]);
    expect(wire).toMatchObject({ days: 14, to: FROM, zone: 'Europe/Bucharest', lat: 44.43, lon: 26.1 });
    expect(wire.entities['light.hall'].map((e) => e[1])).toEqual(['on', 'off']);
    expect(wire.covers).toEqual([{ entity: 'light.hall', verbs: ['turn_off'], at: [1395], sun: [], sensors: [] }]);
    expect(sent.every((s) => s.method === 'GET')).toBe(true);
    expect(sent.some((s) => s.path.endsWith('/old'))).toBe(false);
    expect(parseRoutines(JSON.parse(JSON.stringify(wire))).days).toBe(14);
  });

  it('still loads the history, with covers null, when the token is not an administrator', async () => {
    const wire = await setup({ admin: false }).gateway.load(MAIN_HA_HOME, ['light.hall'], 14, FROM);
    expect(wire.covers).toBeNull();
    expect(wire.entities['light.hall']).toBeDefined();
  });

  it('gives null place when Home Assistant does not say', async () => {
    const { gateway, ha } = setup();
    const base = ha.fetch;
    ha.fetch = async (path, init) => (path === 'config' ? new Response('no', { status: 500 }) : base(path, init));
    expect(await gateway.load(MAIN_HA_HOME, ['light.hall'], 14, FROM)).toMatchObject({ zone: null, lat: null, lon: null });
  });

  it('fails the whole load when the history cannot be given', async () => {
    const { gateway, ha } = setup();
    ha.fetch = async (path) => (path.startsWith('history/') ? new Response('no', { status: 500 }) : Response.json({}));
    await expect(gateway.load(MAIN_HA_HOME, ['light.hall'], 14, FROM)).rejects.toThrow('HTTP 500');
  });
});
