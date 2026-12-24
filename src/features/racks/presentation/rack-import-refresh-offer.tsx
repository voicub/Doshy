'use client';
import { useMemo } from 'react';
import type { Plan } from '@/features/plans/domain/plan.model';
import { refreshRackPieces } from '@/features/racks/application/use-rack-import';
import { refreshMounted } from '@/features/racks/domain/rack-import-refresh.utils';
import type { ImportCandidate } from '@/features/racks/domain/rack-import.utils';

/** Beside the door and light offers: pieces already in a rack that the scan knows better (an older import, a link to a copy). One press updates their name and links; their place and kind stay. */
export default function RackImportRefreshOffer({
  plan,
  candidates,
  editable,
  onDone,
}: {
  plan: Plan;
  candidates: readonly ImportCandidate[];
  editable: boolean;
  onDone: (note: string) => void;
}) {
  const changed = useMemo(() => refreshMounted(plan, candidates).changed, [plan, candidates]);
  if (changed.length === 0) return null;
  return (
    <div className="rki-door">
      <p>
        {changed.length === 1 ? 'One piece' : `${changed.length} pieces`} already in a rack can take
        the name and Home Assistant links of this scan: <b>{changed.join(', ')}</b>. Their place and
        kind do not change.
      </p>
      <button
        type="button"
        className="btn"
        disabled={!editable}
        onClick={() => {
          const done = refreshRackPieces(candidates);
          if (done) onDone(`Updated ${done.changed.length} piece(s) already in a rack.`);
        }}
      >
        Update {changed.length === 1 ? 'it' : 'them'} from this scan
      </button>
    </div>
  );
}
