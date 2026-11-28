import { describe, expect, it } from 'vitest';
import { fakeHa, HOME, STATES } from './map-ha.harness';
import { HttpError } from '@/core/services/http/http.errors';
import { MapError } from '@/features/map/domain/map.errors';

describe('MapGateway', () => {
  it('reads the states of the home through the Home Assistant service', async () => {
    const { gateway, ha } = fakeHa(() => ({ success: true }));
    expect(await gateway.states(HOME)).toEqual(STATES);
    expect(ha.callsTo('fetchOf')[0].args).toEqual([HOME]);
  });

  it('treats anything but a list as no states', async () => {
    const { gateway, ha } = fakeHa(() => ({ success: true }));
    ha.fetch = async () => Response.json({ not: 'a list' });
    expect(await gateway.states(HOME)).toEqual([]);
  });

  it('says Home Assistant is unreachable when the states cannot be read', async () => {
    const { gateway } = fakeHa(() => ({ success: true }), { statesStatus: 500 });
    await expect(gateway.states(HOME)).rejects.toMatchObject({ status: 502, message: 'Home Assistant unreachable.' });
  });

  it('sends the whitelisted commands and returns their result', async () => {
    const { gateway, sent } = fakeHa(() => ({ success: true, result: [{ id: 'gym' }] }));
    expect(await gateway.run(HOME, { type: 'zone/list' })).toEqual([{ id: 'gym' }]);
    expect(sent).toEqual([{ id: 1, type: 'zone/list' }]);
  });

  it('the gate refuses any other command before it leaves', async () => {
    const { gateway, sent } = fakeHa(() => ({ success: true }));
    for (const type of ['call_service', 'config/auth/delete', 'person/update_user', '', undefined])
      await expect(gateway.run(HOME, { type })).rejects.toBeInstanceOf(MapError);
    expect(sent).toHaveLength(0);
  });

  it('carries the error code of a refused command', async () => {
    const { gateway } = fakeHa(() => ({ success: false, error: { code: 'unauthorized' } }));
    await expect(gateway.run(HOME, { type: 'zone/list' })).rejects.toMatchObject({ haCode: 'unauthorized' });
  });

  it('allow refuses an extra home that is not allowed (a private address typed into a form)', async () => {
    const { gateway } = fakeHa(() => ({ success: true }));
    await expect(gateway.allow({ id: 'extra', baseUrl: 'http://169.254.169.254', token: 't' })).rejects.toBeInstanceOf(HttpError);
    await expect(gateway.allow(HOME)).resolves.toBeUndefined(); // the built-in home is the owner's own setting
  });
});
