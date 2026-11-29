import { inject, injectable } from 'inversify';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import type { IHomeAssistantService } from '@/core/services/home-assistant/home-assistant.service.interface';
import { HttpError } from '@/core/services/http/http.errors';
import { LOGGER_TYPES } from '@/core/services/logger/logger.types';
import type { ILoggerService } from '@/core/services/logger/logger.service.interface';
import { errorMessage } from '@/core/utils/guards.utils';
import type { IEnergyPrefsGateway } from '@/features/energy/domain/energy-prefs.gateway.interface';
import type { IEnergyPrefsUseCase } from '@/features/energy/domain/energy-prefs.usecase.interface';
import type { EnergyGuess } from '@/features/energy/domain/energy-prefs.utils';
import { ENERGY_TYPES } from '@/features/energy/domain/energy.types';

@injectable()
export class EnergyPrefsUseCase implements IEnergyPrefsUseCase {
  constructor(
    @inject(ENERGY_TYPES.PrefsGateway) private readonly gateway: IEnergyPrefsGateway,
    @inject(HA_TYPES.HomeAssistantService) private readonly ha: IHomeAssistantService,
    @inject(LOGGER_TYPES.LoggerService) private readonly log: ILoggerService,
  ) {}

  async guess(req: Request): Promise<EnergyGuess | null> {
    try {
      return await this.gateway.read(this.ha.resolve(req));
    } catch (e) {
      if (e instanceof HttpError) throw e; // an unknown home is not "Home Assistant cannot be asked"
      this.log.error('energy-prefs:', errorMessage(e));
      return null;
    }
  }
}
