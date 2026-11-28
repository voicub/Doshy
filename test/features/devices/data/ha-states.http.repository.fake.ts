import { FakeBase } from '@test/support/fake-base';
import type { HAState, ServiceCall } from '@/features/devices/domain/ha-state.model';
import type { IHaStatesRepository } from '@/features/devices/domain/ha-states.repository.interface';

/**
 * In-memory entity list of one home. `toggleEntity` flips on and off in the list like Home Assistant does; `callService` is only recorded.
 * Like the real repository, an unchanged list is handed back as the same array.
 */
export class FakeHaStatesRepository extends FakeBase<keyof IHaStatesRepository> implements IHaStatesRepository {
  constructor(private states: HAState[] = []) {
    super();
  }

  /** What the next `fetchStates` answers (a new array: a changed list). */
  set(states: HAState[]): void {
    this.states = states;
  }

  async fetchStates(): Promise<HAState[]> {
    await this.enter('fetchStates', []);
    return this.states;
  }

  async toggleEntity(entityId: string): Promise<void> {
    await this.enter('toggleEntity', [entityId]);
    this.states = this.states.map((s) => (s.entity_id === entityId ? { ...s, state: s.state === 'on' ? 'off' : 'on' } : s));
  }

  async callService(call: ServiceCall): Promise<void> {
    await this.enter('callService', [call]);
  }
}
