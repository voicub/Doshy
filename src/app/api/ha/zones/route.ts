import { getInjection } from '@/core/di/container.server';
import '@/features/map/domain/map.server.module';
import type { IMapUseCase } from '@/features/map/domain/map.usecase.interface';
import { MAP_TYPES } from '@/features/map/domain/map.types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const map = () => getInjection<IMapUseCase>(MAP_TYPES.MapUseCase);

/** Home Assistant zones for the Map (docs/map.md): GET lists, POST creates, PUT changes the given fields, DELETE needs `confirm: true`. Admin token needed to edit. */
export const GET = (req: Request) => map().zones(req, 'list');
export const POST = (req: Request) => map().zones(req, 'create');
export const PUT = (req: Request) => map().zones(req, 'update');
export const DELETE = (req: Request) => map().zones(req, 'delete');
