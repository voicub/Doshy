'use client';
import dynamic from 'next/dynamic';
import PanelLoading from '@/core/components/ui/panel-loading';
import { useMapUi } from '@/features/map/application/map.store';
const MapScreen = dynamic(() => import('./map.screen'), {
  ssr: false,
  loading: () => <PanelLoading title="Map" side="right" />,
});
/** The Map loads the first time it is opened (the kiosk never downloads it). */
export default function MapHost() {
  return useMapUi((s) => s.open) ? <MapScreen /> : null;
}
