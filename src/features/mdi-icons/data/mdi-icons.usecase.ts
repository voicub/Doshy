// What the /api/icons/* routes share: the request gate (same origin, switch, rate limit), the icons and the error reply. Routes stay thin.
import { inject, injectable } from 'inversify';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import type { IHttpService } from '@/core/services/http/http.service.interface';
import { LOGGER_TYPES } from '@/core/services/logger/logger.types';
import type { ILoggerService } from '@/core/services/logger/logger.service.interface';
import { EXTERNAL_OFF_MESSAGE, externalDataEnabled } from '@/core/utils/external-data.utils';
import { errorMessage } from '@/core/utils/guards.utils';
import { windowLimiter } from '@/core/utils/window-limiter.utils';
import { NO_STORE } from '@/features/mdi-icons/domain/mdi-icons.constants';
import { MdiError } from '@/features/mdi-icons/domain/mdi-icons.errors';
import { MDI_TYPES } from '@/features/mdi-icons/domain/mdi-icons.types';
import type { IMdiIconsUseCase } from '@/features/mdi-icons/domain/mdi-icons.usecase.interface';
import type { IMdiIconifyGateway } from '@/features/mdi-icons/domain/mdi-iconify.gateway.interface';
import type { MdiIcon } from '@/features/mdi-icons/domain/mdi.utils';

// A plan names a dozen kinds of icon and the picker asks for a grid at once, but the answers are kept: the rate of requests the browser may make is wide, and the one that
// matters is how often this SERVER calls Iconify (a public service that asks for fair use): at most 60 a minute (the gateway's `allow`), whatever the browsers ask.
const BROWSER_REQUESTS_PER_MINUTE = 300;
const MINUTE_MS = 60_000;

@injectable()
export class MdiIconsUseCase implements IMdiIconsUseCase {
  private readonly anyRequest = windowLimiter(BROWSER_REQUESTS_PER_MINUTE, MINUTE_MS);

  constructor(
    @inject(MDI_TYPES.Gateway) private readonly gateway: IMdiIconifyGateway,
    @inject(HTTP_TYPES.HttpService) private readonly http: IHttpService,
    @inject(LOGGER_TYPES.LoggerService) private readonly logger: ILoggerService,
  ) {}

  gate(
    req: Request,
    env: Readonly<Record<string, string | undefined>> = process.env,
  ): Response | null {
    if (env.DOSHY_GUEST_ONLY === '1')
      return Response.json({ error: 'Not found' }, { status: 404, headers: NO_STORE });
    const refused = this.http.refuse(req);
    if (refused) return refused;
    if (!externalDataEnabled(env))
      return Response.json(
        { error: EXTERNAL_OFF_MESSAGE, code: 'off' },
        { status: 403, headers: NO_STORE },
      );
    if (!this.anyRequest())
      return Response.json(
        { error: 'Too many requests at once. Try again in a moment.', code: 'slow_down' },
        { status: 429, headers: NO_STORE },
      );
    return null;
  }

  failure(e: unknown): Response {
    if (e instanceof MdiError)
      return Response.json(
        { error: e.message, code: e.status === 503 ? 'offline' : 'failed' },
        { status: e.status, headers: NO_STORE },
      );
    this.logger.error(`mdi icons: ${errorMessage(e)}`);
    return Response.json(
      { error: 'Something went wrong fetching icons.', code: 'failed' },
      { status: 500, headers: NO_STORE },
    );
  }

  get(names: readonly string[]): Promise<Record<string, MdiIcon>> {
    return this.gateway.get(names);
  }

  search(term: string, max: number): Promise<string[]> {
    return this.gateway.search(term, max);
  }
}
