'use client';
import type { ReactNode } from 'react';
import Skeleton from '@/core/components/ui/skeleton';
import GuestPin from './guest-pin';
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
          <section className="hud guest-card">
            <h1 className="guest-title">This link does not work</h1>
            <p className="guest-note">
              It may have expired, or the person who shared it has turned it off. Ask them for a new
              one.
            </p>
          </section>
        </Card>
      );
    case 'problem':
      return (
        <Card>
          <section className="hud guest-card" role="alert">
            <h1 className="guest-title">Could not open this view</h1>
            <p className="guest-note">{screen.message}</p>
            <button type="button" className="btn primary" onClick={retry}>
              Try again
            </button>
          </section>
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
