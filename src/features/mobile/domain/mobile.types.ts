export const MOBILE_TYPES = {
  DashboardsRepository: Symbol.for('MobileDashboardsRepository'), // server
  DashboardsUseCase: Symbol.for('MobileDashboardsUseCase'), // server
  DashboardsClient: Symbol.for('MobileDashboardsClient'), // browser
  Configurator: Symbol.for('MobileConfigurator'), // browser: opens the configurator from other features
};
