import { inject, injectable } from 'inversify';
import { entsoeStamp } from '@/features/advisor/domain/advisor-feeds.utils';
import { ADVISOR_TYPES } from '@/features/advisor/domain/advisor.types';
import type { IAdvisorEntsoeGateway } from '@/features/advisor/domain/advisor-entsoe.gateway.interface';
import type { IAdvisorExternalFetch } from '@/features/advisor/domain/advisor-external-fetch.service.interface';

@injectable()
export class AdvisorEntsoeGateway implements IAdvisorEntsoeGateway {
  constructor(@inject(ADVISOR_TYPES.ExternalFetch) private readonly external: IAdvisorExternalFetch) {}

  dayAhead(token: string, zone: string, startMs: number, endMs: number): Promise<string> {
    const url = new URL('https://web-api.tp.entsoe.eu/api');
    url.search = new URLSearchParams({
      securityToken: token,
      documentType: 'A44',
      in_Domain: zone,
      out_Domain: zone,
      periodStart: entsoeStamp(startMs),
      periodEnd: entsoeStamp(endMs),
    }).toString();
    return this.external.text(url);
  }
}
