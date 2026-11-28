export const POLYHAVEN_TYPES = {
  Gateway: Symbol.for('PolyHavenGateway'), // server
  UseCase: Symbol.for('PolyHavenUseCase'), // server
  RequestGuard: Symbol.for('PolyHavenRequestGuard'), // server
  Client: Symbol.for('PolyHavenClient'), // browser
};
