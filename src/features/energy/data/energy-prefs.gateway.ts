import { injectable } from 'inversify';
import { MAX_HOMES } from '@/core/services/home-assistant/ha-connections.utils';
import { HaWebSocket, allowHome } from '@/core/services/home-assistant/ha-server.utils';
import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';
import { ttlCache } from '@/core/utils/ttl-cache.utils';
import type { IEnergyPrefsGateway } from '@/features/energy/domain/energy-prefs.gateway.interface';
import { parseEnergyPrefs, type EnergyGuess } from '@/features/energy/domain/energy-prefs.utils';
import { wsCommand, type SocketFactory } from '@/core/services/home-assistant/ha-ws-command.utils';

const FAILURE = 'Home Assistant could not read its energy setup';
const TIMEOUT_MS = 5000;
/** Each uncached read opens a WebSocket to Home Assistant; the setup rarely changes, so a minute is plenty. One entry per home. */
const CACHE_MS = 60_000;

/** Asks Home Assistant for its Energy dashboard setup over the websocket API. Rejects on auth failure, error, close or timeout. */
export async function readEnergyPrefs(base: string, token: string, WS: SocketFactory, timeoutMs = TIMEOUT_MS): Promise<EnergyGuess> {
  return parseEnergyPrefs(await wsCommand(base, token, WS, { type: 'energy/get_prefs' }, FAILURE, timeoutMs));
}

@injectable()
export class EnergyPrefsGateway implements IEnergyPrefsGateway {
  private readonly cache = ttlCache<EnergyGuess>(CACHE_MS, MAX_HOMES + 1);

  read(home: HaHome): Promise<EnergyGuess> {
    return this.cache.get(home.id, () => this.load(home));
  }

  private async load(home: HaHome): Promise<EnergyGuess> {
    await allowHome(home);
    return readEnergyPrefs(home.baseUrl, home.token, HaWebSocket);
  }
}
