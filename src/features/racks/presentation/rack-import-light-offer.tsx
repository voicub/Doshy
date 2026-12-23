'use client';
import { useMemo } from 'react';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { Plan } from '@/features/plans/domain/plan.model';
import { linkRackLight } from '@/features/racks/application/use-rack-import';
import { lightOffer } from '@/features/racks/domain/rack-import-light.utils';
import type { HaRegistry } from '@/features/twin-sync/domain/twin-registry.model';

/** The wizard's offer beside the door one: a light whose name says it is the LED strip of this rack, one press to link it (one undo step). Nothing when there is none. */
export default function RackImportLightOffer({
  plan,
  rack,
  rackName,
  known,
  registry,
  editable,
  onLinked,
}: {
  plan: Plan;
  rack: string;
  rackName: string;
  known: Readonly<Record<string, HAState | undefined>>;
  registry: HaRegistry | undefined;
  editable: boolean;
  onLinked: (note: string) => void;
}) {
  const offer = useMemo(
    () => lightOffer(plan, rack, known, registry),
    [plan, rack, known, registry],
  );
  if (!offer) return null;
  return (
    <div className="rki-door">
      <p>
        <b>{offer.name}</b> looks like the LED strip of this rack. Linked, the strip inside the rack
        follows it.
      </p>
      <button
        type="button"
        className="btn"
        disabled={!editable}
        onClick={() => {
          if (linkRackLight(rack, offer.entity))
            onLinked(`${offer.name} is now the strip light of ${rackName}.`);
        }}
      >
        Use {offer.name} as the light of this rack
      </button>
    </div>
  );
}
