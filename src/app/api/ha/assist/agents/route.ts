import { getInjection } from '@/core/di/container.server';
import '@/features/assist/domain/assist.server.module';
import { ASSIST_TYPES } from '@/features/assist/domain/assist.types';
import type { IAssistUseCase } from '@/features/assist/domain/assist.usecase.interface';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** The conversation agents Home Assistant lists plus its configured language (docs/assist.md). */
export const GET = (req: Request) =>
  getInjection<IAssistUseCase>(ASSIST_TYPES.UseCase).listAgents(req);
