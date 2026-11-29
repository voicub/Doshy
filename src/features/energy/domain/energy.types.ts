export const ENERGY_TYPES = {
  PrefsRepository: Symbol.for('EnergyPrefsRepository'), // browser: GET /api/ha/energy-prefs
  PrefsGateway: Symbol.for('EnergyPrefsGateway'), // server: Home Assistant's Energy dashboard setup
  PrefsUseCase: Symbol.for('EnergyPrefsUseCase'), // server: what /api/ha/energy-prefs does
};
