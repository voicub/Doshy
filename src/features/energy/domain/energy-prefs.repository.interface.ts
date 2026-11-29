import type { EnergySources } from './energy.utils';

/** The browser side of GET /api/ha/energy-prefs. */
export interface IEnergyPrefsRepository {
  /** What Home Assistant's Energy dashboard setup says, as sources; null when it could not be asked (the name guesses still work). Never rejects. */
  guess(): Promise<EnergySources | null>;
}
