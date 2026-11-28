export const MDI_TYPES = {
  Client: Symbol.for('MdiClient'), // browser: /api/icons over HTTP
  Cache: Symbol.for('MdiCache'), // browser: the icons kept for next time (localStorage)
  IconifySettings: Symbol.for('MdiIconifySettings'), // server: the folder, rate limit and log of the Iconify client
  Gateway: Symbol.for('MdiIconifyGateway'), // server: the Iconify API
  UseCase: Symbol.for('MdiIconsUseCase'), // server
};
