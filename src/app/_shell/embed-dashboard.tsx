'use client';
import { useEffect } from 'react';
import { useActivePlan } from '@/features/plans/application/active-plan.store';
import { parseEmbed, roomIdByName } from '@/core/utils/embed.utils';
import { useStore } from '@/features/plans/application/plans.store';
import Atmosphere from '@/features/sky/presentation/atmosphere';
import Scene3D from './scene-3d';
import { useSiteSession } from '@/features/site/application/use-site-session';
import { useHaAreas, useHaPolling } from './use-dashboard-effects';

/**
 * `?embed=1`: only the 3D scene, for a card on another page (docs/lovelace-card.md). Read-only: no panels, no automations, no picture upload, and the
 * database layer sends nothing (the plan sync service `frozen`, src/features/plans/application/plan-sync.service.ts). The plan is the one `?plan=` names, else the home plan; this view never changes the plan the owner's own devices show.
 */
export default function EmbedDashboard() {
  const ready = useActivePlan((s) => s.status === 'ready'); // before that the store still holds the starter plan: showing it would flash a wrong house
  const room = parseEmbed(location.search).room;
  useHaPolling(useStore((s) => s.refreshStates));
  useHaAreas();
  useSiteSession();

  useEffect(() => {
    if (!ready) return;
    const s = useStore.getState();
    if (s.view !== 'live') s.setView('live'); // the plan's last view may have been an editor
    const id = room ? roomIdByName(s.plan.rooms, room) : null;
    if (id) s.setIsolatedRoom(id);
  }, [ready, room]);

  return (
    <div className="app view-live">
      <section className="stage">
        {ready ? <Scene3D /> : <p className="embed-wait">Waiting for Doshy...</p>}
      </section>
      <Atmosphere view="live" />
    </div>
  );
}
