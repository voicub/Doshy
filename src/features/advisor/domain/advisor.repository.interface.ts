import type { AdvisorPlace } from '@/features/advisor/domain/advisor-data.model';
import type { HourPoint, PvSlot } from '@/features/advisor/domain/advisor-forecast.utils';
import type { PriceSlot } from '@/features/advisor/domain/advisor-prices.utils';
import type { AdvisorSettings } from '@/features/advisor/domain/advisor-settings.utils';

export type AdvisorSettingsReply = { settings: AdvisorSettings; tokenSaved: boolean };

/** The data reply with every field checked: what the store feeds the planner. */
export type AdvisorWireData = {
  zone: string;
  place: AdvisorPlace | null;
  prices: PriceSlot[];
  pv: PvSlot[];
  hours: HourPoint[];
  /** A valid ISO 4217 code, or null when the server sent none. */
  currency: string | null;
  notes: string[];
  updatedAt: number | null;
};

/** The browser side of /api/advisor/*. Every method rejects with a readable message. */
export interface IAdvisorRepository {
  loadSettings(): Promise<AdvisorSettingsReply>;
  saveSettings(
    settings: AdvisorSettings,
    token?: string,
    clearToken?: boolean,
  ): Promise<AdvisorSettingsReply>;
  loadData(place: AdvisorPlace | undefined, signal: AbortSignal): Promise<AdvisorWireData>;
}
