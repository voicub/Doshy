import { getInjection } from '@/core/di/container.server';
import '@/features/mdi-icons/domain/mdi-icons.server.module';
import { ICON_CACHE, MAX_NAMES, NO_STORE } from '@/features/mdi-icons/domain/mdi-icons.constants';
import { MDI_TYPES } from '@/features/mdi-icons/domain/mdi-icons.types';
import type { IMdiIconsUseCase } from '@/features/mdi-icons/domain/mdi-icons.usecase.interface';
import { namesOf } from '@/features/mdi-icons/domain/mdi.utils';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Several icons at once: `GET /api/icons/mdi?names=lightbulb,door-open` gives `{ icons: { name: { body, width, height } } }`; a name that is not an icon is simply absent. One bad name refuses the list. */
export async function GET(req: Request) {
  const icons = getInjection<IMdiIconsUseCase>(MDI_TYPES.UseCase);
  const refused = icons.gate(req);
  if (refused) return refused;
  const names = namesOf(new URL(req.url).searchParams.get('names'), MAX_NAMES);
  if (!names)
    return Response.json(
      { error: `Ask for 1 to ${MAX_NAMES} icon names like lightbulb,door-open.` },
      { status: 400, headers: NO_STORE },
    );
  try {
    return Response.json({ icons: await icons.get(names) }, { headers: ICON_CACHE });
  } catch (e) {
    return icons.failure(e);
  }
}
