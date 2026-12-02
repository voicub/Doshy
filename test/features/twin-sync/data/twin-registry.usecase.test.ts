import { describe, expect, it } from 'vitest';
import { FakeHomeAssistantService } from '@test/core/services/home-assistant/home-assistant.service.fake';
import { FakeBase } from '@test/support/fake-base';
import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';
import { EMPTY_REGISTRY, type HaRegistry } from '@/features/twin-sync/domain/twin-registry.model';
import type { ITwinRegistryGateway } from '@/features/twin-sync/domain/twin-registry.gateway.interface';
import { TwinRegistryUseCase } from '@/features/twin-sync/data/twin-registry.usecase';

class FakeTwinRegistryGateway extends FakeBase<keyof ITwinRegistryGateway> implements ITwinRegistryGateway {
  constructor(public registry: HaRegistry = EMPTY_REGISTRY) {
    super();
  }
  async read(home: HaHome): Promise<HaRegistry> {
    await this.enter('read', [home]);
    return this.registry;
  }
}

const req = new Request('http://doshy.test/api/ha/registry');

describe('TwinRegistryUseCase.registry', () => {
  it('reads the registry of the home of the request', async () => {
    const ha = new FakeHomeAssistantService();
    ha.home = { ...ha.home, id: 'abc123def4' };
    const gateway = new FakeTwinRegistryGateway();
    await expect(new TwinRegistryUseCase(gateway, ha).registry(req)).resolves.toBe(EMPTY_REGISTRY);
    expect((gateway.callsTo('read')[0].args[0] as { id: string }).id).toBe('abc123def4');
  });

  it('lets an unknown home propagate without reading', async () => {
    const ha = new FakeHomeAssistantService();
    ha.resolveError = new Error('unknown home');
    const gateway = new FakeTwinRegistryGateway();
    await expect(new TwinRegistryUseCase(gateway, ha).registry(req)).rejects.toThrow('unknown home');
    expect(gateway.callsTo('read')).toHaveLength(0);
  });
});
