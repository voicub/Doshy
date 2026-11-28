import { inject, injectable } from 'inversify';
import { LOGGER_TYPES } from '@/core/services/logger/logger.types';
import type { ILoggerService } from '@/core/services/logger/logger.service.interface';
import type { IIssGateway, IssFeed } from '@/features/sky/domain/iss.gateway.interface';
import type { IIssUseCase } from '@/features/sky/domain/iss.usecase.interface';
import { SKY_TYPES } from '@/features/sky/domain/sky.types';

@injectable()
export class IssUseCase implements IIssUseCase {
  constructor(
    @inject(SKY_TYPES.IssGateway) private readonly gateway: IIssGateway,
    @inject(LOGGER_TYPES.LoggerService) private readonly logger: ILoggerService,
  ) {}

  async current(): Promise<IssFeed> {
    try {
      return await this.gateway.current();
    } catch (e) {
      // The gateway answers `unavailable` itself; this is for what it did not expect. Nothing from upstream reaches the client.
      this.logger.warn('iss: unexpected failure', e);
      return { unavailable: true };
    }
  }
}
