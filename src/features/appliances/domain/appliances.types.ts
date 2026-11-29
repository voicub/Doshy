export const APPLIANCES_TYPES = {
  CurtainAutomationClient: Symbol.for('AppliancesCurtainAutomationClient'), // browser: GET /api/automation/curtains
  CurtainAutomationRepository: Symbol.for('AppliancesCurtainAutomationRepository'), // server: what the rule remembers (settings table)
  CurtainHomeGateway: Symbol.for('AppliancesCurtainHomeGateway'), // server: Home Assistant for the dawn rule
  CurtainAutomationService: Symbol.for('AppliancesCurtainAutomationService'), // server: the dawn rule loop, started by instrumentation.ts
  CurtainAutomationUseCase: Symbol.for('AppliancesCurtainAutomationUseCase'), // server: what GET /api/automation/curtains answers
};
