import type { ThreeEvent } from '@react-three/fiber';
import { Vector3 } from 'three';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { useRackUi } from '@/features/racks/application/rack-ui.store';
import { pickOnRay } from '@/features/racks/domain/rack-pick.utils';
import { rigGearOf } from '@/features/racks/domain/rack-rig-gear.utils';

/** The handlers of a rack's root group (Live view only: the editing views keep the normal picking of the rack). ONE handler set serves the whole rig. */
type RackPointerProps = {
  onClick: (e: ThreeEvent<MouseEvent>) => void;
  onPointerMissed: () => void;
  onPointerOver: () => void;
  onPointerOut: () => void;
};

const origin = new Vector3();
const dir = new Vector3();

/**
 * A tap on a closed rack opens it (the Rack panel and the camera answer to `useRackUi`). A tap on an open rack selects the piece under it, found from the tap's ray in the rack
 * frame (rack-pick.utils.ts): no mesh of the rig is raycast. A tap on anything else in the scene closes the open rack (`onPointerMissed` is called for every click that did not
 * land on this group).
 */
export function rackPointerProps(rackId: string): RackPointerProps {
  return {
    onClick: (e) => {
      e.stopPropagation();
      const ui = useRackUi.getState();
      if (ui.open !== rackId) {
        if (!ui.pinned) ui.openRack(rackId); // an embedded rack view stays on its own rack
        return;
      }
      const { plan } = useStore.getState();
      const rack = plan.items.find((i) => i.id === rackId);
      const spec = rack && CATALOG[rack.kind]?.rack;
      if (!rack || !spec) return;
      const toRack = e.eventObject.matrixWorld.clone().invert();
      origin.copy(e.ray.origin).applyMatrix4(toRack);
      dir.copy(e.ray.direction).transformDirection(toRack);
      const up = rack.elev ?? 0; // the rig stands on the rack's own base: heights are measured from it
      ui.select(
        pickOnRay(
          spec,
          rigGearOf(plan.items, rackId),
          [origin.x, origin.y - up, origin.z],
          [dir.x, dir.y, dir.z],
        ),
      );
    },
    onPointerMissed: () => {
      const ui = useRackUi.getState();
      if (ui.open === rackId) ui.closeRack();
    },
    onPointerOver: () => void (document.body.style.cursor = 'pointer'),
    onPointerOut: () => void (document.body.style.cursor = ''),
  };
}
