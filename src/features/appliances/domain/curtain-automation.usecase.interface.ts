import type { DbScope } from '@/core/services/db/database.service.interface';
import type { CurtainAutomationStatus } from './curtain-automation.model';

export interface ICurtainAutomationUseCase {
  /** What the dawn rule did last, for the curtain inspector. */
  status(scope: DbScope): CurtainAutomationStatus;
}
