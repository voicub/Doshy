import { inject, injectable } from 'inversify';
import type { AdvisorPlace } from '@/features/advisor/domain/advisor-data.model';
import { ADVISOR_TYPES } from '@/features/advisor/domain/advisor.types';
import type { IAdvisorExternalFetch } from '@/features/advisor/domain/advisor-external-fetch.service.interface';
import type { IAdvisorOpenMeteoGateway } from '@/features/advisor/domain/advisor-open-meteo.gateway.interface';

@injectable()
export class AdvisorOpenMeteoGateway implements IAdvisorOpenMeteoGateway {
  constructor(@inject(ADVISOR_TYPES.ExternalFetch) private readonly external: IAdvisorExternalFetch) {}

  async forecast(place: AdvisorPlace): Promise<unknown> {
    const url = new URL('https://api.open-meteo.com/v1/forecast');
    url.search = new URLSearchParams({
      latitude: String(place.lat),
      longitude: String(place.lon),
      hourly: 'temperature_2m,cloud_cover,shortwave_radiation,precipitation_probability,pressure_msl',
      timeformat: 'unixtime',
      timezone: 'UTC',
      forecast_days: '3',
    }).toString();
    return JSON.parse(await this.external.text(url));
  }
}
