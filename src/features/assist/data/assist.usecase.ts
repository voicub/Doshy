// The shared body of src/app/api/ha/assist and src/app/api/ha/assist/agents: same origin, guest-only refusal, bounded body, one bounded bucket per server (not per client key), plain-sentence errors.
import { inject, injectable } from 'inversify';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type {
  HaFetch,
  IHomeAssistantService,
} from '@/core/services/home-assistant/home-assistant.service.interface';
import { HttpError } from '@/core/services/http/http.errors';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import { tokenBucket } from '@/core/utils/token-bucket.utils';
import type { IAssistGateway } from '@/features/assist/domain/assist.gateway.interface';
import { ASSIST_TYPES } from '@/features/assist/domain/assist.types';
import type { IAssistUseCase } from '@/features/assist/domain/assist.usecase.interface';
import { parseAssistRequest } from '@/features/assist/domain/assist.utils';

const MAX_BODY = 4096;
const PER_MINUTE = 20;
const GUEST = 'Assist is unavailable in guest mode.';

@injectable()
export class AssistUseCase implements IAssistUseCase {
  private readonly take: () => boolean;

  constructor(
    @inject(HTTP_TYPES.HttpService) private readonly http: IHttpService,
    @inject(HA_TYPES.HomeAssistantService) private readonly ha: IHomeAssistantService,
    @inject(ASSIST_TYPES.Gateway) private readonly gateway: IAssistGateway,
    @inject(ASSIST_TYPES.Clock) now: () => number,
  ) {
    this.take = tokenBucket(PER_MINUTE, now);
  }

  async ask(req: Request): Promise<Response> {
    let fetchHa: HaFetch;
    try {
      fetchHa = this.ha.fetchFor(req); // an unknown home (404) or a token to enter again (409) is refused before anything else
    } catch (e) {
      return this.ha.failure(e);
    }
    const refused = this.http.refuse(req);
    if (refused) return refused;
    try {
      if (process.env.DOSHY_GUEST_ONLY === '1') return this.http.reply({ error: GUEST }, 403);
      const parsed = parseAssistRequest(await this.http.readJson(req, MAX_BODY));
      if (!parsed.ok) return this.http.reply({ error: parsed.error }, 400);
      if (!this.take())
        return this.http.reply(
          { error: 'Too many Assist requests. Wait a moment and try again.' },
          429,
        );
      return this.http.reply(await this.gateway.process(fetchHa, parsed.value, req.signal));
    } catch (e) {
      if (e instanceof HttpError)
        return this.http.reply({ error: e.message, code: e.code }, e.status);
      return this.http.reply(
        {
          error: req.signal.aborted
            ? 'Assist was cancelled. Home Assistant may already have carried it out.'
            : 'Home Assistant did not answer. Check its connection and Assist settings.',
        },
        502,
      );
    }
  }

  async listAgents(req: Request): Promise<Response> {
    const refused = this.http.refuse(req);
    if (refused) return refused;
    if (process.env.DOSHY_GUEST_ONLY === '1') return Response.json({ error: GUEST }, { status: 403 });
    try {
      const reply = await this.gateway.agents(this.ha.resolve(req));
      return Response.json(reply, { headers: { 'cache-control': 'no-store' } });
    } catch {
      return this.ha.failure(
        new Error(
          'Assist is not set up in Home Assistant, its agent list is unavailable, or Home Assistant refused the token.',
        ),
      );
    }
  }
}
