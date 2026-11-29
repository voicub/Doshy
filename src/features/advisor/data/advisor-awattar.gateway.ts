import { inject, injectable } from 'inversify';
import { AWATTAR_HOSTS } from '@/features/advisor/domain/advisor-feeds.utils';
import { ADVISOR_TYPES } from '@/features/advisor/domain/advisor.types';
import type { IAdvisorAwattarGateway } from '@/features/advisor/domain/advisor-awattar.gateway.interface';
import type { IAdvisorExternalFetch } from '@/features/advisor/domain/advisor-external-fetch.service.interface';

@injectable()
export class AdvisorAwattarGateway implements IAdvisorAwattarGateway {
  constructor(@inject(ADVISOR_TYPES.ExternalFetch) private readonly external: IAdvisorExternalFetch) {}

  async market(market: 'at' | 'de'): Promise<unknown> {
    return JSON.parse(await this.external.text(new URL('/v1/marketdata', AWATTAR_HOSTS[market])));
  }
}
