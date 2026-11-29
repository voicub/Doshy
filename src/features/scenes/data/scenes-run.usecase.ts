// POST /api/ha/scene: run a list of service calls (a scene). Everything is checked first (src/features/scenes/domain/scene-run.utils.ts), then the calls go out together and each one
// reports for itself, so a lamp that is offline does not stop the curtains.
import { inject, injectable } from 'inversify';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type { IHomeAssistantService } from '@/core/services/home-assistant/home-assistant.service.interface';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { errorMessage } from '@/core/utils/guards.utils';
import { tokenBucket } from '@/core/utils/token-bucket.utils';
import { DEVICES_TYPES } from '@/features/devices/domain/devices.types';
import type { IHaStatesGateway } from '@/features/devices/domain/ha-states.gateway.interface';
import { checkBatch, type KnownStates } from '@/features/scenes/domain/scene-run.utils';
import type { IScenesGateway } from '@/features/scenes/domain/scenes.gateway.interface';
import { SCENES_TYPES } from '@/features/scenes/domain/scenes.types';
import type { IScenesRunUseCase } from '@/features/scenes/domain/scenes-run.usecase.interface';

const MAX_BODY = 64 * 1024;

@injectable()
export class ScenesRunUseCase implements IScenesRunUseCase {
  // A scene is a handful of taps, not a loop: 30 runs a minute is far more than a person makes and stops a stuck client from hammering Home Assistant.
  private readonly take = tokenBucket(30);

  constructor(
    @inject(SCENES_TYPES.Gateway) private readonly gateway: IScenesGateway,
    @inject(HA_TYPES.HomeAssistantService) private readonly ha: IHomeAssistantService,
    @inject(HTTP_TYPES.HttpService) private readonly http: IHttpService,
    @inject(DEVICES_TYPES.StatesGateway) private readonly states: IHaStatesGateway,
  ) {}

  async run(req: Request): Promise<Response> {
    const refused = this.http.refuse(req);
    if (refused) return refused;
    if (!this.take()) return Response.json({ error: 'Too many scenes at once. Try again in a moment.' }, { status: 429 });
    if (!(req.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) return Response.json({ error: 'Send JSON.' }, { status: 415 });
    const text = await req.text().catch(() => '');
    if (text.length > MAX_BODY) return Response.json({ error: 'That request is too large.' }, { status: 413 });
    let body: unknown = null;
    try {
      body = JSON.parse(text);
    } catch {
      /* checked as a bad batch below */
    }
    const r = await this.runBatch(req, body);
    this.states.forget(); // the dashboard re-reads shortly after: that read must not get a copy from before the scene
    return Response.json(r.body, { status: r.status });
  }

  private async runBatch(req: Request, body: unknown): Promise<{ status: number; body: unknown }> {
    const home = this.ha.resolve(req);
    let known: KnownStates;
    try {
      known = await this.gateway.knownStates(home);
    } catch (e) {
      return { status: 502, body: { error: `Home Assistant could not be asked: ${errorMessage(e)}` } };
    }
    const checked = checkBatch(body, known);
    if (!checked.ok) return { status: 400, body: { error: checked.error } };
    const results = await Promise.all(checked.calls.map((c) => (known[c.entity] ? this.gateway.send(home, c) : { ok: false, error: `${c.entity} is not known to Home Assistant any more` })));
    return { status: 200, body: { ok: results.every((r) => r.ok), results } };
  }
}
