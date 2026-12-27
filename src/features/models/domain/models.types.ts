export const MODELS_TYPES = {
  SketchfabEnv: Symbol.for('ModelsSketchfabEnv'), // server
  SketchfabGateway: Symbol.for('ModelsSketchfabGateway'), // server
  SourceEnv: Symbol.for('ModelsSourceEnv'), // server
  SafeFetch: Symbol.for('ModelsSafeFetch'), // server
  SourceRegistry: Symbol.for('ModelsSourceRegistry'), // server
  Source: Symbol.for('ModelsSource'), // server, multi: one per library
  LibraryUseCase: Symbol.for('ModelsLibraryUseCase'), // server
  ResourcesRepository: Symbol.for('ModelsResourcesRepository'), // server
  ResourcesUseCase: Symbol.for('ModelsResourcesUseCase'), // server
  ModelStore: Symbol.for('ModelsModelStore'), // browser
  ModelTemplates: Symbol.for('ModelsModelTemplates'), // browser
  Stats: Symbol.for('ModelsStats'), // browser
  Reoptimise: Symbol.for('ModelsReoptimise'), // browser
  ModelCache: Symbol.for('ModelsModelCache'), // browser
  PendingQueue: Symbol.for('ModelsPendingQueue'), // browser
  ServerClient: Symbol.for('ModelsServerClient'), // browser
  FinderClient: Symbol.for('ModelsFinderClient'), // browser
  SkinLibrary: Symbol.for('ModelsSkinLibrary'), // browser
};
