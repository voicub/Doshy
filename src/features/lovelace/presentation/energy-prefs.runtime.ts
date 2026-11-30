import { createAsyncCache } from '@/features/lovelace/domain/lovelace-cache.utils';
import {
  parseEnergyPrefs,
  type EnergyPrefsModel,
} from '@/features/lovelace/domain/lovelace-energy-prefs.utils';
import type { Hass } from '@/features/lovelace/domain/lovelace-hass.model';

// The Energy dashboard preferences (`energy/get_prefs`) for the energy cards: asked once, shared by every card, kept five minutes. A failure (no energy integration set up, a
// user without access, no connection) gives null and is never kept, so the next paint may try again.

const prefs = createAsyncCache<EnergyPrefsModel>(5 * 60_000, 2);

export async function fetchEnergyPrefs(hass: Hass): Promise<EnergyPrefsModel | null> {
  try {
    return await prefs.get('prefs', async () =>
      parseEnergyPrefs(await hass.callWS<unknown>({ type: 'energy/get_prefs' })),
    );
  } catch {
    return null;
  }
}

export const clearEnergyPrefsCache = (): void => prefs.clear();
