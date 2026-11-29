export const ROUTINES_TYPES = {
  Client: Symbol.for('RoutinesClient'), // browser
  ScanService: Symbol.for('RoutinesScanService'), // browser
  Gateway: Symbol.for('RoutinesGateway'), // server
  UseCase: Symbol.for('RoutinesUseCase'), // server
};
