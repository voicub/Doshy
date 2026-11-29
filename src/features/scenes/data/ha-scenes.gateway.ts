// What a scene run asks Home Assistant: the states the validators read (src/features/scenes/domain/scene-run.utils.ts) and one service call. Each call reports for itself, so a lamp
// that is offline does not stop the curtains. The fetch comes from IHomeAssistantService (a fake in tests: Home Assistant is never reached).
import { inject, injectable } from 'inversify';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type { HaHome, IHomeAssistantService } from '@/core/services/home-assistant/home-assistant.service.interface';
import { errorMessage } from '@/core/utils/guards.utils';
import { shapeStates } from '@/features/devices/domain/ha-states.utils';
import type { Call, KnownStates } from '@/features/scenes/domain/scene-run.utils';
import type { CallOutcome, IScenesGateway } from '@/features/scenes/domain/scenes.gateway.interface';

@injectable()
export class HaScenesGateway implements IScenesGateway {
  constructor(@inject(HA_TYPES.HomeAssistantService) private readonly ha: IHomeAssistantService) {}

  async knownStates(home: HaHome): Promise<KnownStates> {
    const res = await this.ha.fetchOf(home)('states');
    if (!res.ok) throw new Error(`Home Assistant answered HTTP ${res.status}`);
    const out: KnownStates = {};
    for (const s of shapeStates(await res.json())) out[s.entity_id] = { state: s.state, attributes: s.attributes };
    return out;
  }

  async send(home: HaHome, c: Call): Promise<CallOutcome> {
    try {
      const res = await this.ha.fetchOf(home)(`services/${c.domain}/${c.service}`, { method: 'POST', body: JSON.stringify(c.data) });
      return res.ok ? { ok: true } : { ok: false, error: `Home Assistant refused it (HTTP ${res.status})` };
    } catch (e) {
      return { ok: false, error: errorMessage(e) };
    }
  }
}
