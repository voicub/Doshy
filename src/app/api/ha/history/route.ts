import { getInjection } from '@/core/di/container.server';
import '@/features/live/domain/live.server.module';
import type { IHistoryUseCase } from '@/features/live/domain/history.usecase.interface';
import { LIVE_TYPES } from '@/features/live/domain/live.types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Read-only history: numeric entities bucket-averaged, the rest as state changes, `attrs` as `entity|attr` change series. Cached ~30 s. */
export const GET = (req: Request) =>
  getInjection<IHistoryUseCase>(LIVE_TYPES.HistoryUseCase).history(req);
