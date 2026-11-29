import { getInjection } from '@/core/di/container.server';
import '@/features/models/domain/models.server.module';
import type { IModelLibraryUseCase } from '@/features/models/domain/model-library.usecase.interface';
import { MODELS_TYPES } from '@/features/models/domain/models.types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Tells the page whether real car models can be downloaded (never the token itself). */
export async function GET() {
  const library = getInjection<IModelLibraryUseCase>(MODELS_TYPES.LibraryUseCase);
  return Response.json(library.status(), { headers: { 'Cache-Control': 'no-store' } });
}
