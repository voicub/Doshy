'use client';
import { linkRackDoor } from '@/features/racks/application/use-rack-import';
import type { DoorOffer } from '@/features/racks/domain/rack-import-view.utils';

type Props = {
  rack: string;
  rackName: string;
  offer: DoorOffer;
  editable: boolean;
  onLinked: (note: string) => void;
};

/** A contact sensor that looks like the door of the rack: one press links it (only when the rack has no door contact yet). */
export default function RackImportDoorOffer({ rack, rackName, offer, editable, onLinked }: Props) {
  return (
    <div className="rki-door">
      <p>
        <b>{offer.name}</b> looks like the door of this rack. Linked, the rack shows when the door
        is open.
      </p>
      <button
        type="button"
        className="btn"
        disabled={!editable}
        onClick={() => {
          if (linkRackDoor(rack, offer.entity))
            onLinked(`${offer.name} is now the door of ${rackName}.`);
        }}
      >
        Use {offer.name} as the door of this rack
      </button>
    </div>
  );
}
