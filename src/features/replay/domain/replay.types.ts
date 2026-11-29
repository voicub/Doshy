export const REPLAY_TYPES = {
  State: Symbol.for('ReplayState'), // browser: the one switch that makes the app read-only while a past moment is shown
  HistoryRepository: Symbol.for('ReplayHistoryRepository'), // browser: GET /api/ha/history/replay
  HistoryGateway: Symbol.for('ReplayHistoryGateway'), // server: Home Assistant history queries and their answers, cached
  HistoryUseCase: Symbol.for('ReplayHistoryUseCase'), // server: what /api/ha/history/replay does
};
