'use client';
import dynamic from 'next/dynamic';
import MapHost from '@/features/map/presentation/map-host';

// Browser only (the stores read the browser's storage and the address), and loaded on demand so the page itself is tiny.
const MobileApp = dynamic(() => import('@/features/mobile/presentation/mobile-app'), {
  ssr: false,
});

/**
 * The page of one mobile dashboard: the viewer plus the Map screen it can open. The two features meet here (a feature never renders another one),
 * the Map is laid over the dashboard where the viewer puts its `overlay`.
 */
export default function MobileViewer({ id }: { id: number }) {
  return <MobileApp key={id} id={id} overlay={<MapHost />} />;
}
