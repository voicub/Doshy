import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { EventsGateway } from '@/features/time-machine/data/events.gateway';
import { EventsUseCase } from '@/features/time-machine/data/events.usecase';
import { SeriesGateway } from '@/features/time-machine/data/series.gateway';
import { SeriesUseCase } from '@/features/time-machine/data/series.usecase';
import type { IEventsGateway } from './events.gateway.interface';
import type { IEventsUseCase } from './events.usecase.interface';
import type { ISeriesGateway } from './series.gateway.interface';
import type { ISeriesUseCase } from './series.usecase.interface';
import { TIME_MACHINE_TYPES } from './time-machine.types';

export const TimeMachineServerModule = new ContainerModule(
  (options: ContainerModuleLoadOptions) => {
    options.bind<ISeriesGateway>(TIME_MACHINE_TYPES.SeriesGateway).to(SeriesGateway);
    options.bind<ISeriesUseCase>(TIME_MACHINE_TYPES.SeriesUseCase).to(SeriesUseCase);
    options.bind<IEventsGateway>(TIME_MACHINE_TYPES.EventsGateway).to(EventsGateway);
    options.bind<IEventsUseCase>(TIME_MACHINE_TYPES.EventsUseCase).to(EventsUseCase);
  },
);
registerModule(TimeMachineServerModule);
