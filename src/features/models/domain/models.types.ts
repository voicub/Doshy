export const MODELS_TYPES = {
  SketchfabEnv: Symbol.for('ModelsSketchfabEnv'), // server
  SketchfabGateway: Symbol.for('ModelsSketchfabGateway'), // server
  LibraryUseCase: Symbol.for('ModelsLibraryUseCase'), // server
  ResourcesRepository: Symbol.for('ModelsResourcesRepository'), // server
  ResourcesUseCase: Symbol.for('ModelsResourcesUseCase'), // server
  ModelStore: Symbol.for('ModelsModelStore'), // browser
  ModelTemplates: Symbol.for('ModelsModelTemplates'), // browser
  Stats: Symbol.for('ModelsStats'), // browser
  ModelCache: Symbol.for('ModelsModelCache'), // browser
  PendingQueue: Symbol.for('ModelsPendingQueue'), // browser
  ServerClient: Symbol.for('ModelsServerClient'), // browser
  FinderClient: Symbol.for('ModelsFinderClient'), // browser
  SkinLibrary: Symbol.for('ModelsSkinLibrary'), // browser
};
