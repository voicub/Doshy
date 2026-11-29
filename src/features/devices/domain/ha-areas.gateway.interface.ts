import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';
import type { HaArea } from './ha-areas.utils';

export type AreasPayload = { areas: HaArea[]; entityArea: Record<string, string | null> };

/** Home Assistant's areas and which entity sits in which (areas live in its websocket registry, read here through the template API). Server only. */
export interface IHaAreasGateway {
  /** Cached a minute per home; browsers asking together share one render. Throws when Home Assistant cannot be asked. */
  read(home: HaHome): Promise<AreasPayload>;
}
