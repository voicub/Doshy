// What the /api/polyhaven/* routes share: the request gate (external data switch, request budget) and the budgets of what leaves the machine. The same origin check is the route's.
import { injectable } from 'inversify';
import { EXTERNAL_OFF_MESSAGE, externalDataEnabled } from '@/core/utils/external-data.utils';
import { windowLimiter } from '@/core/utils/window-limiter.utils';
import type { IPolyHavenRequestGuard } from '@/features/polyhaven/domain/polyhaven-request.guard.interface';
import type { PhFailure } from '@/features/polyhaven/domain/polyhaven.usecase.interface';

@injectable()
export class PolyHavenRequestGuard implements IPolyHavenRequestGuard {
  // A grid page asks for up to 96 thumbnails at once and the browser keeps them: the cap on requests is wide. Real downloads (the API and the file host) are capped at 90 a
  // minute for the whole server; preview pictures come from Poly Haven's picture server, which is made for browsers, at up to 600 a minute (each is fetched once, then kept).
  private readonly anyRequest = windowLimiter(900, 60_000);
  private readonly upstream = windowLimiter(90, 60_000);
  private readonly thumbs = windowLimiter(600, 60_000);

  check(): PhFailure | null {
    if (!externalDataEnabled()) return { ok: false, status: 403, body: { error: EXTERNAL_OFF_MESSAGE, code: 'off' } };
    if (!this.anyRequest()) return { ok: false, status: 429, body: { error: 'Too many requests at once. Try again in a moment.', code: 'slow_down' } };
    return null;
  }

  allowUpstream(cdn: boolean): boolean {
    return cdn ? this.thumbs() : this.upstream();
  }
}
