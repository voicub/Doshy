'use client';
import dynamic from 'next/dynamic';
import { useEffect } from 'react';
import { useExploded } from '@/core/lib/exploded.store';
import { useActivePlan } from '@/features/plans/application/active-plan.store';
import { parseEmbed, roomIdByName } from '@/core/utils/embed.utils';
import { gateInView } from '@/core/utils/in-view.utils';
import { startPolling } from '@/core/utils/poll.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { levelIdOf } from '@/features/plans/domain/levels.utils';
import { useRackUi } from '@/features/racks/application/rack-ui.store';
import { rackIdByName } from '@/features/racks/domain/rack-embed.utils';
import Atmosphere from '@/features/sky/presentation/atmosphere';
import { useSiteSession } from '@/features/site/application/use-site-session';
import Scene3D from './scene-3d';
import { useSceneHold } from './use-scene-hold';
import { STATES_POLL_MS, useHaAreas } from './use-dashboard-effects';

const RackEmbedPanel = dynamic(() => import('@/features/racks/presentation/rack-embed-panel'), {
  ssr: false,
}); // only a `panel=1` rack view downloads it

/**
 * `?embed=1`: only the 3D scene, for a card on another page (docs/lovelace-card.md). Read-only: no panels, no automations, no picture upload, and the
 * database layer sends nothing (the plan sync service `frozen`, src/features/plans/application/plan-sync.service.ts). The plan is the one `?plan=` names, else the home plan; this view never changes the plan the owner's own devices show.
 * `view=room:<name>` isolates a room; `view=rack[:<name>]` opens that rack as the app's "Open rack" does (doors open, camera on its front, the walls in the way lowered), pinned: it stays open.
 */
export default function EmbedDashboard() {
  const ready = useActivePlan((s) => s.status === 'ready'); // before that the store still holds the starter plan: showing it would flash a wrong house
  const { room, rack, panel, exploded } = parseEmbed(location.search);
  const rackId = useStore((s) => (ready && rack !== null ? rackIdByName(s.plan, rack) : null));
  const refreshStates = useStore((s) => s.refreshStates);
  useEffect(() => {
    const gate = gateInView(document.documentElement, refreshStates, STATES_POLL_MS / 2); // a card the dashboard around it scrolled away asks for nothing
    const stop = startPolling(gate.tick, STATES_POLL_MS);
    return () => {
      stop();
      gate.stop();
    };
  }, [refreshStates]);
  useHaAreas();
  useSiteSession();

  useEffect(() => {
    if (!ready) return;
    const s = useStore.getState();
    if (s.view !== 'live') s.setView('live'); // the plan's last view may have been an editor
    const id = room ? roomIdByName(s.plan.rooms, room) : null;
    if (id) s.setIsolatedRoom(id);
  }, [ready, room]);

  useEffect(() => {
    if (ready && exploded > 0) useExploded.getState().setAmount(exploded); // `exploded=` of the address: the house starts lifted apart (view only, nothing is saved)
  }, [ready, exploded]);

  useEffect(() => {
    const item = rackId ? useStore.getState().plan.items.find((i) => i.id === rackId) : null;
    if (!rackId || !item) return;
    useStore.getState().setActiveLevel(levelIdOf(useStore.getState().plan, item));
    useRackUi.getState().pinRack(rackId);
  }, [rackId]);
  const hold = useSceneHold(true); // after the effects above: the start reads the room and the rack they chose. The wait ends when the models of this view are drawn, so the card shows real models when it appears

  return (
    <div className="app view-live">
      <section className="stage">
        {ready && <Scene3D />}
        {hold !== 'gone' && (
          <p className="embed-wait" role="status" data-leaving={hold === 'leaving' || undefined}>
            Waiting for Doshy...
          </p>
        )}
      </section>
      {panel && rackId && <RackEmbedPanel rackId={rackId} />}
      <Atmosphere view="live" />
    </div>
  );
}
