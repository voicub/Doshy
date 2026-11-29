import { getInjection } from '@/core/di/container.server';
import '@/features/mdi-icons/domain/mdi-icons.server.module';
import { ICON_CACHE, NO_STORE } from '@/features/mdi-icons/domain/mdi-icons.constants';
import { MDI_TYPES } from '@/features/mdi-icons/domain/mdi-icons.types';
import type { IMdiIconsUseCase } from '@/features/mdi-icons/domain/mdi-icons.usecase.interface';
import { isMdiName } from '@/features/mdi-icons/domain/mdi.utils';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** One icon: `GET /api/icons/mdi/<name>` gives `{ name, body, width, height }` (the drawing, already checked), 400 for a name that is not an icon name, 404 when there is no such icon. */
export async function GET(req: Request, ctx: { params: Promise<{ name: string }> }) {
  const icons = getInjection<IMdiIconsUseCase>(MDI_TYPES.UseCase);
  const refused = icons.gate(req);
  if (refused) return refused;
  const { name } = await ctx.params;
  if (!isMdiName(name))
    return Response.json(
      { error: 'That is not an icon name.' },
      { status: 400, headers: NO_STORE },
    );
  try {
    const icon = (await icons.get([name]))[name];
    return icon
      ? Response.json({ name, ...icon }, { headers: ICON_CACHE })
      : Response.json({ error: 'There is no such icon.' }, { status: 404, headers: NO_STORE });
  } catch (e) {
    return icons.failure(e);
  }
}
