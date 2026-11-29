import type { DbScope } from '@/core/services/db/database.service.interface';
import type { AdvisorData } from '@/features/advisor/domain/advisor-data.model';

export interface IAdvisorDataUseCase {
  /** Prices, solar and weather for the request's home, composed from the saved settings. Sources that fail become notes, never errors. */
  load(req: Request, scope: DbScope): Promise<AdvisorData>;
}
