export const TWIN_TYPES = {
  RegistryClient: Symbol.for('TwinRegistryClient'), // browser: GET /api/ha/registry
  RegistryGateway: Symbol.for('TwinRegistryGateway'), // server: Home Assistant's floor, area, device and entity registries
  RegistryUseCase: Symbol.for('TwinRegistryUseCase'), // server: what /api/ha/registry does
};
