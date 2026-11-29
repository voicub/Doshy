import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';

/** What the advisor reads from Home Assistant. Read only; answers are kept 30 minutes per fetch function. */
export interface IAdvisorHomeGateway {
  config(home: HaHome): Promise<unknown>;
  states(home: HaHome): Promise<unknown>;
  /** weather.get_forecasts (hourly) of an entity: read only, it returns data and changes nothing. */
  forecasts(home: HaHome, entity: string): Promise<unknown>;
}
