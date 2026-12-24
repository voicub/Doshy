'use client';
import { useMemo } from 'react';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { useStore } from '@/features/plans/application/plans.store';
import type { Item } from '@/features/plans/domain/plan.model';
import { ridersOf } from '@/features/standing-desk/domain/desk-carry.utils';
import {
  attachOnDesk,
  groupDeskWithRiders,
  strandedOn,
} from '@/features/standing-desk/domain/desk-attach.utils';

const pieces = (n: number) => `${n} ${n === 1 ? 'piece' : 'pieces'}`;

/**
 * What stands over a desk without going up and down with it, and the groups that carry things: a button puts the stray pieces on the desk top and in the desk's
 * group, another groups the desk with what already rides it, and a quiet line says when all of it is grouped. Each is one undo step.
 */
export default function DeskAttachOptions({ item }: { item: Item }) {
  const plan = useStore((s) => s.plan);
  const editPlan = useStore((s) => s.editPlan);
  const { stranded, riding } = useMemo(
    () => ({ stranded: strandedOn(plan, item), riding: ridersOf(plan, item).length }),
    [plan, item],
  );
  const grouped = item.group ? plan.items.filter((o) => o.group === item.group).length - 1 : 0;

  return (
    <>
      {stranded.length > 0 && (
        <>
          <small className="field-note" role="status">
            {pieces(stranded.length)} over the desk {stranded.length === 1 ? 'does' : 'do'} not move
            with it: {stranded.map((o) => CATALOG[o.kind]?.label ?? o.kind).join(', ')}.
          </small>
          <button
            type="button"
            className="btn desk-attach"
            onClick={() => editPlan((p) => attachOnDesk(p, item.id))}
          >
            Attach {pieces(stranded.length)} to the desk
          </button>
        </>
      )}
      {!item.group && riding > 0 && (
        <button
          type="button"
          className="btn desk-attach"
          onClick={() => editPlan((p) => groupDeskWithRiders(p, item.id))}
        >
          Group the desk and what is on it
        </button>
      )}
      {grouped > 0 && (
        <small className="field-note">
          Grouped with {pieces(grouped)}: they rise with the desk.
        </small>
      )}
    </>
  );
}
