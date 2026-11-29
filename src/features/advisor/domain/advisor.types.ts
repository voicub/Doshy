export const ADVISOR_TYPES = {
  Repository: Symbol.for('AdvisorRepository'), // browser
  SettingsRepository: Symbol.for('AdvisorSettingsRepository'), // server
  SettingsUseCase: Symbol.for('AdvisorSettingsUseCase'), // server
  DataUseCase: Symbol.for('AdvisorDataUseCase'), // server
  ExternalFetch: Symbol.for('AdvisorExternalFetch'), // server
  AwattarGateway: Symbol.for('AdvisorAwattarGateway'), // server
  EntsoeGateway: Symbol.for('AdvisorEntsoeGateway'), // server
  OpenMeteoGateway: Symbol.for('AdvisorOpenMeteoGateway'), // server
  HomeGateway: Symbol.for('AdvisorHomeGateway'), // server
};
