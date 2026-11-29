export const ALERTS_TYPES = {
  Beep: Symbol.for('AlertsBeepService'), // browser
  NotificationsClient: Symbol.for('AlertsNotificationsClient'), // browser
  NotificationsSeenRepository: Symbol.for('AlertsNotificationsSeenRepository'), // browser
  NotificationsGateway: Symbol.for('AlertsNotificationsGateway'), // server
  NotificationsUseCase: Symbol.for('AlertsNotificationsUseCase'), // server
  SocketFactory: Symbol.for('AlertsSocketFactory'), // server: the WebSocket class the read goes through
};
