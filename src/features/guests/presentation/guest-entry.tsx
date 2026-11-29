'use client';
import dynamic from 'next/dynamic';
import type { GuestSceneSlot } from './guest-viewer';

// Browser only: the stores and three.js need the browser, and this page must find out it is the guest page (location) before any store starts (src/core/lib/guest-mode.utils).
const GuestViewer = dynamic(() => import('./guest-viewer'), { ssr: false });

/** `scene` draws the shared home once the link is known to work (the shell composes it: a feature never renders the 3D scene itself). */
export default function GuestEntry({ token, scene }: { token: string; scene: GuestSceneSlot }) {
  return <GuestViewer token={token} scene={scene} />;
}
