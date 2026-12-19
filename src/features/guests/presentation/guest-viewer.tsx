'use client';
import type { ReactNode } from 'react';
import Skeleton from '@/core/components/ui/skeleton';
import GuestHead from './guest-head';
import GuestPin from './guest-pin';
import Plate from '@/core/components/ui/plate';
import { useGuestView } from '@/features/guests/application/use-guest-view';
import './guest.css';

/** What the shell hands the viewer to draw the shared home: its name and whether read-only live states are on. */
export type GuestSceneSlot = (info: { name: string; live: boolean }) => ReactNode;

const Card = ({ children }: { children: ReactNode }) => (
  <main className="guest-shell">{children}</main>
);

/** `/view/<token>`: a read-only look at one shared plan. Asks for the PIN when the link has one, says plainly when the link does not work (any more), else shows the home. */
export default function GuestViewer({ token, scene }: { token: string; scene: GuestSceneSlot }) {
  const { screen, enter, retry } = useGuestView(token);
  switch (screen.kind) {
    case 'ready':
      return scene({ name: screen.name, live: screen.live });
    case 'pin':
      return (
        <Card>
          <GuestPin token={token} onUnlocked={enter} />
        </Card>
      );
    case 'gone':
      return (
        <Card>
          <Plate as="section" ticks className="guest-card">
            <GuestHead title="This link does not work" />
            <p className="guest-note">
              It may have expired, or the person who shared it has turned it off. Ask them for a new
              one.
            </p>
          </Plate>
        </Card>
      );
    case 'problem':
      return (
        <Card>
          <Plate as="section" ticks className="guest-card" role="alert">
            <GuestHead title="Could not open this view" />
            <p className="guest-note">{screen.message}</p>
            <button type="button" className="btn primary" onClick={retry}>
              Try again
            </button>
          </Plate>
        </Card>
      );
    default:
      return (
        <Card>
          <Skeleton label="Opening the home" lines={3} className="guest-wait" />
        </Card>
      );
  }
}
