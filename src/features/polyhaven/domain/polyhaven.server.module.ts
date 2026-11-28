import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { PolyHavenGateway } from '@/features/polyhaven/data/polyhaven.gateway';
import { PolyHavenRequestGuard } from '@/features/polyhaven/data/polyhaven-request.guard';
import { PolyHavenUseCase } from '@/features/polyhaven/data/polyhaven.usecase';
import type { IPolyHavenGateway } from '@/features/polyhaven/domain/polyhaven.gateway.interface';
import type { IPolyHavenRequestGuard } from '@/features/polyhaven/domain/polyhaven-request.guard.interface';
import { POLYHAVEN_TYPES } from '@/features/polyhaven/domain/polyhaven.types';
import type { IPolyHavenUseCase } from '@/features/polyhaven/domain/polyhaven.usecase.interface';

export const PolyHavenServerModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IPolyHavenGateway>(POLYHAVEN_TYPES.Gateway).to(PolyHavenGateway);
  options.bind<IPolyHavenRequestGuard>(POLYHAVEN_TYPES.RequestGuard).to(PolyHavenRequestGuard);
  options.bind<IPolyHavenUseCase>(POLYHAVEN_TYPES.UseCase).to(PolyHavenUseCase);
});
