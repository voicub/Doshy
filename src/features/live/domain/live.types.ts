export const LIVE_TYPES = {
  HistoryRepository: Symbol.for('LiveHistoryRepository'), // browser: GET /api/ha/history
  HistoryGateway: Symbol.for('LiveHistoryGateway'), // server: Home Assistant history for the statistics
  HistoryUseCase: Symbol.for('LiveHistoryUseCase'), // server: what /api/ha/history does
};
