import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { EventsHttpRepository } from '@/features/time-machine/data/events.http.repository';
import { SeriesHttpRepository } from '@/features/time-machine/data/series.http.repository';
import type { IEventsRepository } from './events.repository.interface';
import type { ISeriesRepository } from './series.repository.interface';
import { TIME_MACHINE_TYPES } from './time-machine.types';

export const TimeMachineModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<ISeriesRepository>(TIME_MACHINE_TYPES.SeriesRepository).to(SeriesHttpRepository);
  options.bind<IEventsRepository>(TIME_MACHINE_TYPES.EventsRepository).to(EventsHttpRepository);
});
registerModule(TimeMachineModule);
