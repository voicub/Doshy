import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';
import type { EnergyGuess } from './energy-prefs.utils';

/** Home Assistant's Energy dashboard setup (websocket `energy/get_prefs`). Read only. Server only. */
export interface IEnergyPrefsGateway {
  /** Cached a minute per home (each uncached read opens a WebSocket). Rejects on auth failure, error, close or timeout. */
  read(home: HaHome): Promise<EnergyGuess>;
}
