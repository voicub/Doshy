import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { CalendarHttpRepository } from '@/features/calendar/data/calendar.http.repository';
import { CalendarPreferencesLocalRepository } from '@/features/calendar/data/calendar-preferences.local.repository';
import type { ICalendarClient } from './calendar.http.repository.interface';
import type { ICalendarPreferencesRepository } from './calendar-preferences.repository.interface';
import { CALENDAR_TYPES } from './calendar.types';

export const CalendarModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<ICalendarClient>(CALENDAR_TYPES.Client).to(CalendarHttpRepository);
  options
    .bind<ICalendarPreferencesRepository>(CALENDAR_TYPES.Preferences)
    .to(CalendarPreferencesLocalRepository);
});
registerModule(CalendarModule);
