import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SHARED_SCOPE } from '@/core/services/db/connection.utils';
import type { IDatabaseService } from '@/core/services/db/database.service.interface';
import { GuestStatesGateway } from '@/features/guests/data/guest-states.gateway';
import type { StatesSnapshot } from '@/features/devices/domain/ha-states.gateway.interface';
import { FakeHaStatesGateway } from '@test/features/devices/data/ha-states.gateway.fake';

const scope = SHARED_SCOPE;
const database = { open: () => ({}) } as unknown as IDatabaseService;

describe('GuestStatesGateway', () => {
  beforeEach(() => {
    vi.stubEnv('HA_URL', 'http://ha.test:8123');
    vi.stubEnv('HA_TOKEN', 'secret-token');
  });
  afterEach(() => vi.unstubAllGlobals());

  it('gives the entity list of the shared one-second copy', async () => {
    const shared = new FakeHaStatesGateway(() => ({ body: JSON.stringify([{ entity_id: 'light.a', state: 'on' }]), etag: '"1"' }));

    const list = await new GuestStatesGateway(database, shared).load(scope, null);

    expect(list).toEqual([{ entity_id: 'light.a', state: 'on' }]);
    expect(shared.callsTo('shared')[0].args[0]).toBe('main');
  });

  it('parses a copy once: the same fingerprint is answered from the parsed list', async () => {
    let body = JSON.stringify([{ entity_id: 'light.a', state: 'on' }]);
    const shared = new FakeHaStatesGateway((): StatesSnapshot => ({ body, etag: '"1"' }));
    const gateway = new GuestStatesGateway(database, shared);
    const first = await gateway.load(scope, null);

    body = JSON.stringify([{ entity_id: 'light.b', state: 'off' }]);

    expect(await gateway.load(scope, null)).toBe(first);
  });

  it('reads the list again when its fingerprint changes', async () => {
    let n = 0;
    const shared = new FakeHaStatesGateway((): StatesSnapshot => ({ body: JSON.stringify([{ entity_id: `light.n${n}`, state: 'on' }]), etag: `"${n++}"` }));
    const gateway = new GuestStatesGateway(database, shared);

    await gateway.load(scope, null);

    expect(await gateway.load(scope, null)).toEqual([{ entity_id: 'light.n1', state: 'on' }]);
  });

  it('treats an answer that is not a list as no entities', async () => {
    const shared = new FakeHaStatesGateway(() => ({ body: '{"not":"a list"}', etag: '"x"' }));

    expect(await new GuestStatesGateway(database, shared).load(scope, null)).toEqual([]);
  });

  it('asks Home Assistant with its token and throws on a refusal, so the route can say 503', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response('nope', { status: 500 }));
    vi.stubGlobal('fetch', fetchMock);
    class RunsLoad extends FakeHaStatesGateway {
      override async shared(homeId: string, load: () => Promise<unknown>): Promise<StatesSnapshot> {
        return { body: JSON.stringify(await load()), etag: homeId };
      }
    }

    await expect(new GuestStatesGateway(database, new RunsLoad()).load(scope, null)).rejects.toThrow('Home Assistant HTTP 500');

    expect(String(fetchMock.mock.calls[0]?.[0])).toBe('http://ha.test:8123/api/states');
  });
});
