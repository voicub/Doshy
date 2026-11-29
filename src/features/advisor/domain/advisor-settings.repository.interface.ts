import type { DbScope } from '@/core/services/db/database.service.interface';
import type { AdvisorSettings } from '@/features/advisor/domain/advisor-settings.utils';
import type { AdvisorSettingsSave } from '@/features/advisor/domain/advisor-settings-save.utils';

export type AdvisorSettingsView = { settings: AdvisorSettings; tokenSaved: boolean };

/** The advisor settings row and the sealed ENTSO-E token, on the database of a scope. */
export interface IAdvisorSettingsRepository {
  read(scope: DbScope): AdvisorSettingsView;
  /** The saved ENTSO-E token, or null. Server only: it is never put in a reply. */
  token(scope: DbScope): string | null;
  /** Writes the settings and the token change in one transaction (rolled back on any error). */
  save(scope: DbScope, input: AdvisorSettingsSave): AdvisorSettingsView;
}
