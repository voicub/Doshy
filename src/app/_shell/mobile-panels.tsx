'use client';
import { useCallback, useState } from 'react';
import { getInjection } from '@/core/di/container';
import '@/features/devices/domain/devices.module';
import { DEVICES_TYPES } from '@/features/devices/domain/devices.types';
import type { IMediaUiService } from '@/features/devices/domain/media-ui.service.interface';
import { useStore } from '@/features/plans/application/plans.store';
import { DeviceCardPanels } from './dashboard-panels';
import { ClimatePanel } from './lazy-panels';
import { useHaAreas, useHaPolling } from './use-dashboard-effects';
import { useDeviceCards } from './use-device-cards';

/**
 * What a mobile dashboard page keeps beside its cards: the Home Assistant states and areas kept fresh, and the device popovers, camera, curtain and thermostat
 * cards a tap on a card opens. They come from other features, so the page that composes them hands them to the mobile app (a feature never renders another one).
 */
export default function MobilePanels() {
  const [climate, setClimate] = useState<{ entity: string; n: number } | null>(null);
  const openClimate = useCallback(
    (entity?: string) => setClimate({ entity: entity ?? '', n: Date.now() }),
    [],
  );
  const openPlex = useCallback(
    () => getInjection<IMediaUiService>(DEVICES_TYPES.MediaUiService).show(),
    [],
  );
  const cards = useDeviceCards(openClimate, openPlex);
  useHaPolling(useStore((s) => s.refreshStates));
  useHaAreas();
  return (
    <>
      <DeviceCardPanels cards={cards} isWasher={false} openClimate={openClimate} />
      {climate && (
        <ClimatePanel
          key={climate.n}
          entity={climate.entity || undefined}
          onClose={() => setClimate(null)}
        />
      )}
    </>
  );
}
