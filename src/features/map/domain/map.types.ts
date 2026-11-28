export const MAP_TYPES = {
  MapRepository: Symbol.for('MapRepository'), // browser: the HTTP client of /api/ha/zones and /api/ha/persons
  MapNavigator: Symbol.for('MapNavigator'), // browser: opens the Map screen from other features
  MapGateway: Symbol.for('MapGateway'), // server: Home Assistant states and the whitelisted WebSocket commands
  ZonesGateway: Symbol.for('MapZonesGateway'), // server
  PersonsGateway: Symbol.for('MapPersonsGateway'), // server
  MapUseCase: Symbol.for('MapUseCase'), // server: what the two routes do
  SocketFactory: Symbol.for('MapSocketFactory'), // server: the WebSocket class the commands go through
};
