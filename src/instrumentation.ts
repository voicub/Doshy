// Runs once when the Next server starts (a change here needs a server restart). Starts the dawn rule for sun-blocking curtains
// (src/features/appliances/data/curtain-automation.service.ts), which keeps working with no browser open. Does nothing without Home Assistant set up or with HOUSEY_AUTOMATION=off.
import type { ICurtainAutomationService } from './features/appliances/domain/curtain-automation.service.interface';
import type { ILoggerService } from './core/services/logger/logger.service.interface';

export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  // Dynamic on purpose: this file is also built for the edge runtime, which has no node:sqlite; only the Node.js runtime may load the composition root.
  const { getInjection } = await import('./core/di/container.server'); // the core services and the daily database tasks, before the first connection opens
  if (process.env.DOSHY_GUEST_ONLY === '1') return; // a public guest-only copy shares the database with the owner's Doshy and must not also run its automations
  await import('./features/appliances/domain/appliances.server.module'); // the curtain automation and what it needs
  const { APPLIANCES_TYPES } = await import('./features/appliances/domain/appliances.types');
  const { mainConfigured } = await import('./core/services/home-assistant/ha-server.utils'); // dynamic for the same reason as above: the edge build of this file has no node:sqlite
  if (mainConfigured()) {
    const { sharedWsEnabled } = await import('./core/services/home-assistant/ha-ws-pool.utils');
    const { LOGGER_TYPES } = await import('./core/services/logger/logger.types');
    getInjection<ILoggerService>(LOGGER_TYPES.LoggerService).info(
      sharedWsEnabled()
        ? 'home assistant: one shared WebSocket with live states (DOSHY_HA_SHARED_WS=off turns it off)'
        : 'home assistant: shared WebSocket off (DOSHY_HA_SHARED_WS=off): one socket per command, states over REST',
    );
  }
  getInjection<ICurtainAutomationService>(APPLIANCES_TYPES.CurtainAutomationService).start();
}
