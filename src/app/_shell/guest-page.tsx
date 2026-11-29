'use client';
import dynamic from 'next/dynamic';
import GuestEntry from '@/features/guests/presentation/guest-entry';

// The 3D scene (three.js and the rest) is only downloaded once the link is known to work.
const GuestScene = dynamic(() => import('./guest-scene'), { ssr: false });

/** `/view/<token>`: the guest entry (PIN, gone, ready) with the shared home drawn by the scene. The guests feature never renders the scene itself, so it is composed here. */
export default function GuestPage({ token }: { token: string }) {
  return (
    <GuestEntry token={token} scene={({ name, live }) => <GuestScene name={name} live={live} />} />
  );
}
