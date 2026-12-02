export const TIME_MACHINE_TYPES = {
  SeriesRepository: Symbol.for('TimeMachineSeriesRepository'), // browser: GET /api/ha/series
  SeriesGateway: Symbol.for('TimeMachineSeriesGateway'), // server: Home Assistant history and long-term statistics, cached
  SeriesUseCase: Symbol.for('TimeMachineSeriesUseCase'), // server: what /api/ha/series does
  EventsRepository: Symbol.for('TimeMachineEventsRepository'), // browser: GET /api/ha/logbook
  EventsGateway: Symbol.for('TimeMachineEventsGateway'), // server: Home Assistant logbook (websocket), cached
  EventsUseCase: Symbol.for('TimeMachineEventsUseCase'), // server: what /api/ha/logbook does
};
