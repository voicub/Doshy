import { FakeBase } from '@test/support/fake-base';
import type { ITwinRegistryClient } from '@/features/twin-sync/domain/twin-registry.http.repository.interface';
import type { HaRegistry } from '@/features/twin-sync/domain/twin-registry.model';

/** In-memory registry of one home. */
export class FakeTwinRegistryClient extends FakeBase<keyof ITwinRegistryClient> implements ITwinRegistryClient {
  constructor(private registry: HaRegistry) {
    super();
  }

  set(registry: HaRegistry): void {
    this.registry = registry;
  }

  async fetch(): Promise<HaRegistry> {
    const answer = this.registry; // what was set when the call was made
    await this.enter('fetch', []);
    return answer;
  }
}
