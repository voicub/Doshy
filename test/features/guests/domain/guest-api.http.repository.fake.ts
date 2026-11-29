import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { IGuestApiClient } from '@/features/guests/domain/guest-api.http.repository.interface';
import type { GuestReply } from '@/features/guests/domain/guest-data.utils';
import type { Got } from '@/features/guests/domain/guest-screen.utils';
import { FakeBase } from '@test/support/fake-base';

/** The guest page's server side, in memory: what each call answers is a field the test sets. `models` are the files a link serves, by id. */
export class FakeGuestApiClient extends FakeBase<keyof IGuestApiClient> implements IGuestApiClient {
  session: Got<{ pin: boolean; unlocked: boolean }> = {
    ok: true,
    value: { pin: false, unlocked: true },
  };
  pin: Got<true> = { ok: true, value: true };
  plan: Got<GuestReply> | null = null;
  states: Got<Record<string, HAState>> = { ok: true, value: {} };
  readonly models = new Map<string, { ext: 'glb' | 'gltf'; buf: ArrayBuffer }>();

  async fetchSession(token: string) {
    await this.enter('fetchSession', [token]);
    return this.session;
  }

  async sendPin(token: string, pin: string) {
    await this.enter('sendPin', [token, pin]);
    return this.pin;
  }

  async fetchPlan(token: string) {
    await this.enter('fetchPlan', [token]);
    if (!this.plan) throw new Error('no plan set on the fake');
    return this.plan;
  }

  async fetchStates(token: string) {
    await this.enter('fetchStates', [token]);
    return this.states;
  }

  async fetchModel(token: string, id: string) {
    await this.enter('fetchModel', [token, id]);
    return this.models.get(id);
  }
}
