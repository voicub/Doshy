'use client';
import { useMemo } from 'react';
import { useStore } from '@/features/plans/application/plans.store';
import { useEditUi } from '@/features/plan-editor/application/edit.store';
import { useMultiSel } from '@/features/plan-editor/application/multi-select.store';
import { membersOf } from '@/features/plans/domain/item-groups.utils';
import type { Plan } from '@/features/plans/domain/plan.model';
import { boxOf, unionBox, type Box } from '@/features/plan-editor/domain/selection-box.utils';
import { BoxEdges, CYAN, WARN } from './outlines';

const boxes = (plan: Plan, ids: readonly string[]): Box[] =>
  ids.flatMap((id) => boxOf(plan, { type: 'item', id }) ?? []);

/**
 * The outlines of several pieces: a hairline box round each selected piece and one round them all, and, while the pointer rests on a piece of a group that is not selected, a faint
 * box round each member of the group. Nothing is built while nothing is selected and no grouped piece is hovered, so a plan full of groups costs nothing at rest.
 */
export default function GroupOutlines() {
  const plan = useStore((s) => s.plan);
  const ids = useMultiSel((s) => s.ids);
  const hover = useEditUi((s) => s.hover);
  const blocked = useEditUi((s) => !!s.gesture?.blocked);
  const members = useMemo(() => boxes(plan, ids), [plan, ids]);
  const all = useMemo(() => unionBox(members), [members]);
  const hovered = useMemo(() => {
    const it = hover?.type === 'item' ? plan.items.find((i) => i.id === hover.id) : undefined;
    if (!it?.group || ids.includes(it.id)) return [];
    return boxes(
      plan,
      membersOf(plan, it.group).map((m) => m.id),
    );
  }, [plan, hover, ids]);
  const color = blocked ? WARN : CYAN;
  return (
    <>
      {members.map((b, i) => (
        <BoxEdges key={i} box={b} color={color} opacity={0.8} />
      ))}
      {members.length > 1 && all && <BoxEdges box={all} color={color} opacity={0.4} />}
      {hovered.map((b, i) => (
        <BoxEdges key={`h${i}`} box={b} color={CYAN} opacity={0.4} />
      ))}
    </>
  );
}
