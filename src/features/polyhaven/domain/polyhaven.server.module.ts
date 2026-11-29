import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { PolyHavenGateway } from '@/features/polyhaven/data/polyhaven.gateway';
import { PolyHavenRequestGuard } from '@/features/polyhaven/data/polyhaven-request.guard';
import { PolyHavenUseCase } from '@/features/polyhaven/data/polyhaven.usecase';
import type { IPolyHavenGateway } from './polyhaven.gateway.interface';
import type { IPolyHavenRequestGuard } from './polyhaven-request.guard.interface';
import { POLYHAVEN_TYPES } from './polyhaven.types';
import type { IPolyHavenUseCase } from './polyhaven.usecase.interface';

export const PolyHavenServerModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IPolyHavenGateway>(POLYHAVEN_TYPES.Gateway).to(PolyHavenGateway);
  options.bind<IPolyHavenRequestGuard>(POLYHAVEN_TYPES.RequestGuard).to(PolyHavenRequestGuard);
  options.bind<IPolyHavenUseCase>(POLYHAVEN_TYPES.UseCase).to(PolyHavenUseCase);
});
registerModule(PolyHavenServerModule);
