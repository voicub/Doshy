'use client';
import dynamic from 'next/dynamic';
import { useWall } from '@/features/wall-display/application/wall.store';

// The wall display (slides, plan store, sky chart, advisor) is only needed when this device has it switched on: the root layout mounts this stub on every route, and a phone dashboard or a guest page never downloads the display code.
const WallDisplay = dynamic(() => import('./wall-display'), { ssr: false, loading: () => null });

export default function WallDisplayLazy() {
  const on = useWall((s) => s.on);
  return on ? <WallDisplay /> : null;
}
