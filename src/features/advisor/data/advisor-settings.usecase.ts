import { inject, injectable } from 'inversify';
import type { DbScope } from '@/core/services/db/database.service.interface';
import { ADVISOR_TYPES } from '@/features/advisor/domain/advisor.types';
import type {
  AdvisorSettingsView,
  IAdvisorSettingsRepository,
} from '@/features/advisor/domain/advisor-settings.repository.interface';
import { parseSettingsSave } from '@/features/advisor/domain/advisor-settings-save.utils';
import type { IAdvisorSettingsUseCase } from '@/features/advisor/domain/advisor-settings.usecase.interface';

@injectable()
export class AdvisorSettingsUseCase implements IAdvisorSettingsUseCase {
  constructor(
    @inject(ADVISOR_TYPES.SettingsRepository) private readonly settings: IAdvisorSettingsRepository,
  ) {}

  get(scope: DbScope): AdvisorSettingsView {
    return this.settings.read(scope);
  }

  save(scope: DbScope, body: unknown): AdvisorSettingsView {
    return this.settings.save(scope, parseSettingsSave(body));
  }
}
