import type { AdvisorPlace } from '@/features/advisor/domain/advisor-data.model';

/** Open-Meteo hourly forecast. */
export interface IAdvisorOpenMeteoGateway {
  /** The parsed JSON of the 3 day hourly forecast for a place. */
  forecast(place: AdvisorPlace): Promise<unknown>;
}
