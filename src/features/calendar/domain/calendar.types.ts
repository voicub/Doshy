export const CALENDAR_TYPES = {
  EventsRepository: Symbol.for('CalendarEventsRepository'), // server: the dashboard's own events (SQLite)
  Gateway: Symbol.for('CalendarGateway'), // server: Home Assistant's calendars
  UseCase: Symbol.for('CalendarUseCase'), // server
  Client: Symbol.for('CalendarClient'), // browser: the HTTP calls the store makes
  Preferences: Symbol.for('CalendarPreferences'), // browser: what this device remembers (hidden calendars, view, card)
};
