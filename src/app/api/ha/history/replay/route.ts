import { getInjection } from '@/core/di/container.server';
import '@/features/replay/domain/replay.server.module';
import type { IReplayHistoryUseCase } from '@/features/replay/domain/replay-history.usecase.interface';
import { REPLAY_TYPES } from '@/features/replay/domain/replay.types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Read-only history for the replay scrubber: every entity's changes over the last 24 h or 7 days in one compact answer (see src/features/replay/domain/timeline.utils.ts for the format). Cached ~2 min. */
export const GET = (req: Request) =>
  getInjection<IReplayHistoryUseCase>(REPLAY_TYPES.HistoryUseCase).replay(req);
