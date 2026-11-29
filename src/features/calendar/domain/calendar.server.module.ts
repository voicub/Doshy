import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { CalendarEventsSqliteRepository } from '@/features/calendar/data/calendar-events.sqlite.repository';
import { CalendarGateway } from '@/features/calendar/data/calendar.gateway';
import { CalendarUseCase } from '@/features/calendar/data/calendar.usecase';
import type { ICalendarEventsRepository } from './calendar-events.repository.interface';
import type { ICalendarGateway } from './calendar.gateway.interface';
import type { ICalendarUseCase } from './calendar.usecase.interface';
import { CALENDAR_TYPES } from './calendar.types';

export const CalendarServerModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options
    .bind<ICalendarEventsRepository>(CALENDAR_TYPES.EventsRepository)
    .to(CalendarEventsSqliteRepository);
  options.bind<ICalendarGateway>(CALENDAR_TYPES.Gateway).to(CalendarGateway);
  options.bind<ICalendarUseCase>(CALENDAR_TYPES.UseCase).to(CalendarUseCase);
});
registerModule(CalendarServerModule);
