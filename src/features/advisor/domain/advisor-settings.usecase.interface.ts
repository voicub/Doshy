import type { DbScope } from '@/core/services/db/database.service.interface';
import type { AdvisorSettingsView } from '@/features/advisor/domain/advisor-settings.repository.interface';

export interface IAdvisorSettingsUseCase {
  get(scope: DbScope): AdvisorSettingsView;
  /** Validates the request body (HttpError 400 when wrong) and saves it. */
  save(scope: DbScope, body: unknown): AdvisorSettingsView;
}
