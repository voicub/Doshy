import { FakeBase } from '@test/support/fake-base';
import { STATES } from '@test/features/scenes/domain/scene.fixture';
import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';
import type { Call, KnownStates } from '@/features/scenes/domain/scene-run.utils';
import type { CallOutcome, IScenesGateway } from '@/features/scenes/domain/scenes.gateway.interface';

/**
 * Home Assistant as a scene run sees it: `states` is what it knows (the made-up home by default), `refused` names the entities whose call fails with that sentence.
 * Queue `failNext('knownStates')` for Home Assistant being down; `callsTo('send')` lists every call that went out.
 */
export class FakeScenesGateway extends FakeBase<keyof IScenesGateway> implements IScenesGateway {
  constructor(
    public states: KnownStates = STATES,
    public refused: Record<string, string> = {},
  ) {
    super();
  }

  async knownStates(home: HaHome): Promise<KnownStates> {
    await this.enter('knownStates', [home.id]);
    return this.states;
  }

  async send(home: HaHome, call: Call): Promise<CallOutcome> {
    await this.enter('send', [home.id, call]);
    const error = this.refused[call.entity];
    return error ? { ok: false, error } : { ok: true };
  }
}
