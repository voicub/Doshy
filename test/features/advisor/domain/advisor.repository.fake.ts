import { FakeBase } from '@test/support/fake-base';
import type { AdvisorPlace } from '@/features/advisor/domain/advisor-data.model';
import type { AdvisorSettings } from '@/features/advisor/domain/advisor-settings.utils';
import type {
  AdvisorSettingsReply,
  AdvisorWireData,
  IAdvisorRepository,
} from '@/features/advisor/domain/advisor.repository.interface';
import { makeWireData } from './advisor-data.fixture';
import { makeSettings } from './advisor-settings.fixture';

/** The browser repository in memory: `saveSettings` answers what was sent, `loadData` answers `data` and honours the abort signal. */
export class FakeAdvisorRepository
  extends FakeBase<keyof IAdvisorRepository>
  implements IAdvisorRepository
{
  reply: AdvisorSettingsReply = { settings: makeSettings(), tokenSaved: false };
  data: AdvisorWireData = makeWireData();

  async loadSettings(): Promise<AdvisorSettingsReply> {
    await this.enter('loadSettings', []);
    return this.reply;
  }

  async saveSettings(
    settings: AdvisorSettings,
    token?: string,
    clearToken?: boolean,
  ): Promise<AdvisorSettingsReply> {
    await this.enter('saveSettings', [settings, token, clearToken]);
    this.reply = {
      settings,
      tokenSaved: token ? true : clearToken ? false : this.reply.tokenSaved,
    };
    return this.reply;
  }

  async loadData(place: AdvisorPlace | undefined, signal: AbortSignal): Promise<AdvisorWireData> {
    await this.enter('loadData', [place, signal]);
    signal.throwIfAborted();
    return this.data;
  }
}
