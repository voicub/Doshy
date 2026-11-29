import { FakeBase } from '@test/support/fake-base';
import type { DbScope } from '@/core/services/db/database.service.interface';
import type { AdvisorSettingsSave } from '@/features/advisor/domain/advisor-settings-save.utils';
import type {
  AdvisorSettingsView,
  IAdvisorSettingsRepository,
} from '@/features/advisor/domain/advisor-settings.repository.interface';
import { makeSettings } from './advisor-settings.fixture';

/** In-memory settings and token: `save` replaces the stored view like the real row, a token change follows `token` / `clearToken`. */
export class FakeAdvisorSettingsRepository
  extends FakeBase<keyof IAdvisorSettingsRepository>
  implements IAdvisorSettingsRepository
{
  view: AdvisorSettingsView = { settings: makeSettings(), tokenSaved: false };
  private secret: string | null = null;

  withToken(token: string | null): this {
    this.secret = token;
    this.view = { ...this.view, tokenSaved: token !== null };
    return this;
  }

  read(scope: DbScope): AdvisorSettingsView {
    this.record('read', [scope]);
    return this.view;
  }

  token(scope: DbScope): string | null {
    this.record('token', [scope]);
    return this.secret;
  }

  save(scope: DbScope, input: AdvisorSettingsSave): AdvisorSettingsView {
    this.record('save', [scope, input]);
    if (input.token !== null) this.secret = input.token;
    if (input.clearToken) this.secret = null;
    this.view = { settings: input.settings, tokenSaved: this.secret !== null };
    return this.view;
  }
}
