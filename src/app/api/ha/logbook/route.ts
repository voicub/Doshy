import { getInjection } from '@/core/di/container.server';
import '@/features/time-machine/domain/time-machine.server.module';
import type { IEventsUseCase } from '@/features/time-machine/domain/events.usecase.interface';
import { TIME_MACHINE_TYPES } from '@/features/time-machine/domain/time-machine.types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Read-only logbook lines (an entity went to a state, and what caused it) for up to 31 days, newest 3000 kept. Cached ~30 s. */
export const GET = (req: Request) =>
  getInjection<IEventsUseCase>(TIME_MACHINE_TYPES.EventsUseCase).logbook(req);
