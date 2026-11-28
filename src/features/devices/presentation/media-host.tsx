'use client';
import dynamic from 'next/dynamic';
import { useMediaUi } from '@/features/devices/application/media-ui.store';

const MediaPanel = dynamic(() => import('@/features/devices/presentation/media-panel'), {
  ssr: false,
});

/** The media panel, shown while it is open. A page that is not the 3D dashboard (the mobile viewer) lays this over itself; it needs nothing else. */
export default function MediaHost() {
  return useMediaUi((s) => s.open) ? <MediaPanel /> : null;
}
