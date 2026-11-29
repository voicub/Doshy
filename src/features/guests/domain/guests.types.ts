export const GUESTS_TYPES = {
  LinksRepository: Symbol.for('GuestsLinksRepository'), // server: the guest_links table
  SharedPlanRepository: Symbol.for('GuestsSharedPlanRepository'), // server: what a link needs to know about the plan it shows
  SecretsService: Symbol.for('GuestsSecretsService'), // server: tokens, PIN hashes, session cookies
  LimitsService: Symbol.for('GuestsLimitsService'), // server: request counters and the wrong-PIN lockout
  StatesGateway: Symbol.for('GuestsStatesGateway'), // server: Home Assistant's states for a link with live states
  HttpService: Symbol.for('GuestsHttpService'), // server: the guest routes' replies and privacy headers
  LinksUseCase: Symbol.for('GuestsLinksUseCase'), // server: the owner's links (make, list, turn off)
  AccessUseCase: Symbol.for('GuestsAccessUseCase'), // server: what a person holding a link may ask for
  ApiClient: Symbol.for('GuestsApiClient'), // browser: the guest page's calls to its own link's API
  LinksClient: Symbol.for('GuestsLinksClient'), // browser: the owner's calls to /api/db/guest-links
};
