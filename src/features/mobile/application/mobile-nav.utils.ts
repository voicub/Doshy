'use client';
import { getInjection } from '@/core/di/container';
import '@/features/map/domain/map.module';
import type {
  IMapNavigator,
  MapPersonTarget,
} from '@/features/map/domain/map-navigator.service.interface';
import { MAP_TYPES } from '@/features/map/domain/map.types';
import { DEVICE_EVENT } from '@/features/devices/domain/service-actions.utils';
import { homeHref } from '@/features/homes/domain/home-link.utils';
import { withBase } from '@/core/utils/base-path.utils';
import { parseEmbed } from '@/core/utils/embed.utils';
import { parseShortcut } from '@/features/mobile/domain/mobile-cards.utils';
import type { Home } from '@/features/mobile/domain/mobile-view.utils';

/** Open the device card of an entity: the shell listens (the same event a tap on a device in the 3D scene sends). */
export function openDeviceCard(entity: string): void {
  window.dispatchEvent(new CustomEvent(DEVICE_EVENT, { detail: { entity } }));
}

const mapNavigator = () => getInjection<IMapNavigator>(MAP_TYPES.MapNavigator);

/** Shows the Map screen. */
export const openMap = (): void => mapNavigator().open();

/** Opens the Map screen on a person (selected, and centred on their phone's position when they have one). */
export function openMapAt(person: MapPersonTarget): void {
  mapNavigator().openAtPerson(person);
}

/**
 * Where a shortcut leads. The map opens here (the Map screen is part of this page); the 3D home, a room of it and other dashboards are other pages, so
 * the address changes. Inside Home Assistant's sidebar (`embed=1`) they stay embedded.
 */
export function goTo(token: string, planId: number | null, plan: Home['plan']): void {
  const s = parseShortcut(token);
  if (!s) return;
  const embed = parseEmbed(location.search).embed;
  if (s.to === 'map') return openMap();
  if (s.to === 'mobile')
    return void location.assign(withBase(`/m/${s.id}${embed ? '?embed=1' : ''}`));
  const roomName = s.to === 'room' ? plan?.rooms.find((r) => r.id === s.id)?.name : undefined;
  location.assign(
    withBase(homeHref(planId, s.to === 'room' ? s.id : undefined, { embed, roomName })),
  );
}
