import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { PolyHavenHttpRepository } from '@/features/polyhaven/data/polyhaven.http.repository';
import type { IPolyHavenClient } from './polyhaven.repository.interface';
import { POLYHAVEN_TYPES } from './polyhaven.types';

export const PolyHavenModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IPolyHavenClient>(POLYHAVEN_TYPES.Client).to(PolyHavenHttpRepository);
});
