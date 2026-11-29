export const DEVICES_TYPES = {
  StatesRepository: Symbol.for('DevicesStatesRepository'), // browser
  ActionsService: Symbol.for('DevicesActionsService'), // browser
  CameraRepository: Symbol.for('DevicesCameraRepository'), // browser
  CameraSnapshotsService: Symbol.for('DevicesCameraSnapshotsService'), // browser
  RecentEntitiesRepository: Symbol.for('DevicesRecentEntitiesRepository'), // browser
  MediaUiService: Symbol.for('DevicesMediaUiService'), // browser
  EverythingRepository: Symbol.for('DevicesEverythingRepository'), // browser
  AreasClient: Symbol.for('DevicesAreasClient'), // browser
  StatesGateway: Symbol.for('DevicesStatesGateway'), // server
  AreasGateway: Symbol.for('DevicesAreasGateway'), // server
  StatesUseCase: Symbol.for('DevicesStatesUseCase'), // server
  AreasUseCase: Symbol.for('DevicesAreasUseCase'), // server
  CameraUseCase: Symbol.for('DevicesCameraUseCase'), // server
  MediaArtworkUseCase: Symbol.for('DevicesMediaArtworkUseCase'), // server
};
