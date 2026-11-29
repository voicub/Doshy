export const AUTOMATIONS_TYPES = {
  Client: Symbol.for('AutomationsClient'), // browser
  Gateway: Symbol.for('AutomationsGateway'), // server
  UseCase: Symbol.for('AutomationsUseCase'), // server
  RandomId: Symbol.for('AutomationsRandomId'), // server: the random part of a new automation id
};
