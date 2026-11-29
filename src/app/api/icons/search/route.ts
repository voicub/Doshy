import { getInjection } from '@/core/di/container.server';
import '@/features/mdi-icons/domain/mdi-icons.server.module';
import {
  MAX_SEARCH,
  NO_STORE,
  SEARCH_CACHE,
} from '@/features/mdi-icons/domain/mdi-icons.constants';
import { MDI_TYPES } from '@/features/mdi-icons/domain/mdi-icons.types';
import type { IMdiIconsUseCase } from '@/features/mdi-icons/domain/mdi-icons.usecase.interface';
import { searchTerm } from '@/features/mdi-icons/domain/mdi.utils';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DEFAULT_LIMIT = 48;

/** Search the icons: `GET /api/icons/search?q=lamp&limit=48` gives `{ names: ["lamp", "desk-lamp", ...] }`, best first. The drawings come from /api/icons/mdi. */
export async function GET(req: Request) {
  const icons = getInjection<IMdiIconsUseCase>(MDI_TYPES.UseCase);
  const refused = icons.gate(req);
  if (refused) return refused;
  const p = new URL(req.url).searchParams;
  const term = searchTerm(p.get('q'));
  if (!term)
    return Response.json(
      { error: 'Type at least two letters to search.' },
      { status: 400, headers: NO_STORE },
    );
  const limit = Math.min(
    MAX_SEARCH,
    Math.max(1, Math.floor(Number(p.get('limit')) || DEFAULT_LIMIT)),
  );
  try {
    return Response.json({ names: await icons.search(term, limit) }, { headers: SEARCH_CACHE });
  } catch (e) {
    return icons.failure(e);
  }
}
