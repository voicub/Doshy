'use client';
import { useEffect } from 'react';
import { useActivePlan } from '@/features/plans/application/active-plan.store';
import { roomFromSearch } from '@/features/homes/domain/home-link.utils';
import { useStore } from '@/features/plans/application/plans.store';

/**
 * `/?room=<id>` (a Shortcuts card of a mobile dashboard, docs/mobile.md): once the plan is on screen, show that room on its own in 3D. The parameter is then
 * removed from the address, so a reload or a switch to another plan does not open the room again. A room the plan does not have is ignored. Renders nothing.
 */
export default function OpenRoom() {
  const ready = useActivePlan((s) => s.status === 'ready');
  useEffect(() => {
    if (!ready) return;
    const id = roomFromSearch(location.search);
    if (id === null) return;
    const s = useStore.getState();
    if (s.plan.rooms.some((r) => r.id === id)) {
      if (s.view !== 'live') s.setView('live');
      s.setIsolatedRoom(id);
    }
    const q = new URLSearchParams(location.search);
    q.delete('room');
    history.replaceState(
      history.state,
      '',
      `${location.pathname}${q.size ? `?${q}` : ''}${location.hash}`,
    );
  }, [ready]);
  return null;
}
