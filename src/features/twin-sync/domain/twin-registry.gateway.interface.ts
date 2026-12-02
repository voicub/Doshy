import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';
import type { HaRegistry } from './twin-registry.model';

/** Home Assistant's registries, read-only. Server only. */
export interface ITwinRegistryGateway {
  /** Cached a minute per home. The full registry over the websocket API, or what a normal token can read through the template API. Throws when neither answers. */
  read(home: HaHome): Promise<HaRegistry>;
}
