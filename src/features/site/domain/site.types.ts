export const SITE_TYPES = {
  // server: OpenStreetMap buildings + Open-Meteo ground height (GET /api/site/data)
  DataCache: Symbol.for('SiteDataCache'),
  DataGateway: Symbol.for('SiteDataGateway'),
  DataUseCase: Symbol.for('SiteDataUseCase'),
  // server: AWS terrain tiles (GET /api/site/terrain)
  TerrainTileCache: Symbol.for('SiteTerrainTileCache'),
  TerrainTileGateway: Symbol.for('SiteTerrainTileGateway'),
  TerrainUseCase: Symbol.for('SiteTerrainUseCase'),
  // server: Overture Maps buildings (GET /api/site/overture)
  OvertureCache: Symbol.for('SiteOvertureCache'),
  OvertureGateway: Symbol.for('SiteOvertureGateway'),
  OvertureUseCase: Symbol.for('SiteOvertureUseCase'),
  // server: Vectiler city model (GET /api/site/city)
  CityCache: Symbol.for('SiteCityCache'),
  CityGateway: Symbol.for('SiteCityGateway'),
  CityUseCase: Symbol.for('SiteCityUseCase'),
  // server: satellite and street picture tiles (GET /api/site/tile/{z}/{x}/{y})
  TileCache: Symbol.for('SiteTileCache'),
  TileGateway: Symbol.for('SiteTileGateway'),
  TileUseCase: Symbol.for('SiteTileUseCase'),
  // browser: HTTP clients of the routes above, the photo and the city import
  DataClient: Symbol.for('SiteDataClient'),
  ExternalClient: Symbol.for('SiteExternalClient'),
  CityClient: Symbol.for('SiteCityClient'),
  PhotoClient: Symbol.for('SitePhotoClient'),
};
