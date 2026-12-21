'use client';
import { create } from 'zustand';
import { getInjection } from '@/core/di/container';
import { onHomeChange } from '@/core/services/home-assistant/ha-home.utils';
import type { HealthRegistry } from '@/features/health/domain/health.model';
import type { ITwinRegistryClient } from '@/features/twin-sync/domain/twin-registry.http.repository.interface';
import { TWIN_TYPES } from '@/features/twin-sync/domain/twin.types';
import '@/features/twin-sync/domain/twin.module';

type RegistryState = {
  registry: HealthRegistry | null;
  /** The registry could not be read (no admin token, offline): discovery falls back to names. */
  failed: boolean;
  /** Reads the device and entity registry once while the Health panel is open; the phone's device then ties its sensors to the person exactly. */
  load: () => Promise<void>;
};

let inflight: Promise<void> | null = null;
let epoch = 0;
onHomeChange(() => {
  epoch++;
  inflight = null;
  useHealthRegistry.setState({ registry: null, failed: false });
});

export const useHealthRegistry = create<RegistryState>()((set, get) => ({
  registry: null,
  failed: false,
  load: () => {
    if (get().registry) return Promise.resolve();
    inflight ??= (async () => {
      const mine = epoch;
      try {
        const reg = await getInjection<ITwinRegistryClient>(TWIN_TYPES.RegistryClient).fetch();
        if (mine === epoch)
          set({
            registry: {
              devices: reg.devices.map((d) => ({ id: d.id, name: d.name })),
              entities: reg.entities.map((e) => ({ id: e.id, deviceId: e.deviceId })),
            },
            failed: false,
          });
      } catch {
        if (mine === epoch) set({ failed: true });
      } finally {
        if (mine === epoch) inflight = null;
      }
    })();
    return inflight;
  },
}));
