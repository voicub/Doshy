'use client';
import { useStore } from '@/features/plans/application/plans.store';
import { useRackUi } from '@/features/racks/application/rack-ui.store';
import { useRackData, useRackLive } from '@/features/racks/application/use-rack-panel';
import { gearName } from '@/features/racks/domain/rack-names.utils';
import RackElevation from './rack-elevation';
import './rack-embed-panel.css';

const nothing = () => undefined;

/**
 * An embedded rack view's `panel=1`: the rack's front elevation, read-only (names, status LEDs and readout chips, no drag, no add slots), over the left of the 3D view. The 3D camera
 * (use-rack-camera.ts) frames the rack beside it, because the box is the `.rk-embed-panel` it looks for. Hidden under 600 px wide (rack-embed-panel.css).
 */
export default function RackEmbedPanel({ rackId }: { rackId: string }) {
  const face = useRackUi((s) => s.face);
  const selected = useRackUi((s) => s.selected);
  const items = useStore((s) => s.plan.items);
  const { rack, mounted } = useRackData(rackId);
  const live = useRackLive(mounted);
  if (!rack) return null;
  return (
    <aside className="rk-embed-panel" aria-label={`${gearName(rack)}, front view`}>
      <h2 className="rk-embed-name">{gearName(rack)}</h2>
      <RackElevation
        rack={rack}
        items={items}
        face={face}
        live={live}
        editable={false}
        coarse={false}
        selected={selected}
        say={nothing}
        onAdd={nothing}
      />
    </aside>
  );
}
