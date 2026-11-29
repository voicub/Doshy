export const ANOMALY_TYPES = {
  HistoryClient: Symbol.for('AnomalyHistoryClient'), // browser
  ScanUseCase: Symbol.for('AnomalyScanUseCase'), // browser
  HistoryGateway: Symbol.for('AnomalyHistoryGateway'), // server
  UseCase: Symbol.for('AnomalyUseCase'), // server
};
