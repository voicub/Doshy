import { describe, expect, it } from 'vitest';
import { FakeHomeAssistantService } from '@test/core/services/home-assistant/home-assistant.service.fake';
import { FakeHaAreasGateway } from '@test/features/devices/data/ha-areas.gateway.fake';
import { HaAreasUseCase } from '@/features/devices/data/ha-areas.usecase';

const req = new Request('http://doshy.test/api/ha/areas');

describe('HaAreasUseCase.areas', () => {
  it('reads the areas of the home of the request', async () => {
    const payload = { areas: [{ id: 'k', name: 'Kitchen' }], entityArea: { 'light.a': 'k' } };
    const ha = new FakeHomeAssistantService();
    ha.home = { ...ha.home, id: 'abc123def4' };
    const gateway = new FakeHaAreasGateway(payload);
    await expect(new HaAreasUseCase(gateway, ha).areas(req)).resolves.toBe(payload);
    expect((gateway.callsTo('read')[0].args[0] as { id: string }).id).toBe('abc123def4');
  });

  it('lets an unknown home propagate without reading', async () => {
    const ha = new FakeHomeAssistantService();
    ha.resolveError = new Error('unknown home');
    const gateway = new FakeHaAreasGateway();
    await expect(new HaAreasUseCase(gateway, ha).areas(req)).rejects.toThrow('unknown home');
    expect(gateway.callsTo('read')).toHaveLength(0);
  });
});
