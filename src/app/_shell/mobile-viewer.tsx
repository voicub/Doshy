'use client';
import dynamic from 'next/dynamic';
import MediaHost from '@/features/devices/presentation/media-host';
import MapHost from '@/features/map/presentation/map-host';
import MobilePanels from './mobile-panels';

// Browser only (the stores read the browser's storage and the address), and loaded on demand so the page itself is tiny.
const MobileApp = dynamic(() => import('@/features/mobile/presentation/mobile-app'), {
  ssr: false,
});

/**
 * The page of one mobile dashboard: the viewer plus the device cards, the Map screen and the media panel it can open. The features meet here (a feature never renders another one),
 * the Map is laid over the dashboard where the viewer puts its `overlay`.
 */
export default function MobileViewer({ id }: { id: number }) {
  return (
    <MobileApp
      key={id}
      id={id}
      panels={<MobilePanels />}
      overlay={
        <>
          <MediaHost />
          <MapHost />
        </>
      }
    />
  );
}
