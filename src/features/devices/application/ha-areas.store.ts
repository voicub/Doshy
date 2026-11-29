import { create } from 'zustand';
import { getInjection } from '@/core/di/container';
import '@/features/devices/domain/devices.module';
import { onHomeChange } from '@/core/services/home-assistant/ha-home.utils';
import { errorMessage } from '@/core/utils/guards.utils';
import { DEVICES_TYPES } from '@/features/devices/domain/devices.types';
import type { IHaAreasClient } from '@/features/devices/domain/ha-areas.http.repository.interface';
import type { HaArea } from '@/features/devices/domain/ha-areas.utils';

type AreasState = {
  areas: HaArea[];
  /** entity_id -> area id (null = no area). Only entities HA reports a state for are expected, but unknown ids simply miss. */
  entityArea: Record<string, string | null>;
  loaded: boolean;
  error: string | null;
  /** Fetches once; after a failure the next call retries. */
  load: () => Promise<void>;
};

const client = getInjection<IHaAreasClient>(DEVICES_TYPES.AreasClient);
let inflight: Promise<void> | null = null;
let epoch = 0; // counts the homes shown so far: an answer from an older one is dropped

export const useAreas = create<AreasState>((set, get) => ({
  areas: [],
  entityArea: {},
  loaded: false,
  error: null,
  load: () => {
    if (get().loaded) return Promise.resolve();
    inflight ??= (async () => {
      const mine = epoch;
      try {
        const data = await client.fetch();
        if (mine === epoch)
          set({ areas: data.areas, entityArea: data.entityArea, loaded: true, error: null });
      } catch (e) {
        if (mine === epoch) set({ error: errorMessage(e) });
      } finally {
        if (mine === epoch) inflight = null;
      }
    })();
    return inflight;
  },
}));

// Another home on screen: its areas are not this home's.
onHomeChange(() => {
  epoch++;
  inflight = null;
  useAreas.setState({ areas: [], entityArea: {}, loaded: false, error: null });
  void useAreas.getState().load();
});
