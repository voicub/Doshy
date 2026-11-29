import { getInjection } from '@/core/di/container.server';
import '@/features/guests/domain/guests.server.module';
import type { IGuestAccessUseCase } from '@/features/guests/domain/guest-access.usecase.interface';
import type { IGuestHttpService } from '@/features/guests/domain/guest-http.service.interface';
import { GUESTS_TYPES } from '@/features/guests/domain/guests.types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ token: string }> };

const services = () => ({
  http: getInjection<IGuestHttpService>(GUESTS_TYPES.HttpService),
  access: getInjection<IGuestAccessUseCase>(GUESTS_TYPES.AccessUseCase),
});

/** Does this link ask for a PIN, and is this browser already in? */
export async function GET(req: Request, ctx: Ctx) {
  const { token } = await ctx.params;
  const { http, access } = services();
  return http.handle(req, ({ scope, caller }) =>
    http.json(access.sessionStatus(scope, token, caller)),
  );
}

/** `{ pin }`: the right one sets the session cookie; wrong ones are counted and eventually locked out. */
export async function POST(req: Request, ctx: Ctx) {
  const { token } = await ctx.params;
  const { http, access } = services();
  return http.handle(req, async ({ scope, caller }) => {
    http.checkSameOrigin(req);
    const entered = await access.enterPin(scope, token, caller, () => http.readJson(req, 256));
    return entered.pin
      ? http.json({ ok: true, pin: true }, 200, { 'set-cookie': entered.cookie })
      : http.json({ ok: true, pin: false });
  });
}
