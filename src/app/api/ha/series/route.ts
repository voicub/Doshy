import { getInjection } from '@/core/di/container.server';
import '@/features/time-machine/domain/time-machine.server.module';
import type { ISeriesUseCase } from '@/features/time-machine/domain/series.usecase.interface';
import { TIME_MACHINE_TYPES } from '@/features/time-machine/domain/time-machine.types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Read-only history over any window up to 400 days: numeric entities as uniform buckets (recorder history, long-term statistics for what it no longer keeps), the rest as state changes. Cached ~30 s. */
export const GET = (req: Request) =>
  getInjection<ISeriesUseCase>(TIME_MACHINE_TYPES.SeriesUseCase).series(req);
