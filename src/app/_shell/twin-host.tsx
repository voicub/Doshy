'use client';
import { useMaintenanceUi } from '@/features/maintenance/application/maintenance-ui.store';
import { useHealthUi } from '@/features/anomaly/application/health-ui.store';
import { useItemFocus } from '@/features/devices/application/item-focus.store';
import { openRackView } from '@/features/racks/application/rack-commands.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { levelIdOf } from '@/features/plans/domain/levels.utils';
import TwinPanel from '@/features/twin-sync/presentation/twin-panel';
import type { Finding } from '@/features/twin-sync/domain/twin-finding.model';

/** Takes the camera to what a finding is about: its piece or its room, on the right level. */
function showOnModel(f: Finding) {
  const s = useStore.getState();
  s.setView('live');
  const target = f.itemId
    ? s.plan.items.find((i) => i.id === f.itemId)
    : f.roomId
      ? s.plan.rooms.find((r) => r.id === f.roomId)
      : undefined;
  if (target) s.setActiveLevel(levelIdOf(s.plan, target));
  if (f.roomId) s.setIsolatedRoom(f.roomId);
  if (f.itemId) useItemFocus.getState().frameItem(f.itemId);
  else if (f.roomId) useItemFocus.getState().pulseTarget(f.roomId, 'room');
}

/** The twin panel with the links into the other panels (the maintenance board, Home health) and the model, which only the shell may join. */
export default function TwinHost({ onClose }: { onClose: () => void }) {
  return (
    <TwinPanel
      onClose={onClose}
      onShow={showOnModel}
      onOpenMaintenance={() => useMaintenanceUi.getState().show()}
      onOpenHealth={() => useHealthUi.getState().show()}
      onOpenRack={openRackView}
    />
  );
}
