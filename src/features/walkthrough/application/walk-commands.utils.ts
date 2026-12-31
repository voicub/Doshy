import type { Cmd } from '@/features/commands/domain/command.model';
import type { ICommandProvider } from '@/features/commands/domain/command-provider.service.interface';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import type { Plan } from '@/features/plans/domain/plan.model';
import { explodedNow, useExploded } from '@/core/lib/exploded.store';
import { walkHere } from './walk.store';

/** What a walk says when it is asked for while the house is exploded. */
export const EXPLODED_WALK_HINT =
  'Put the house back together to walk through it: turn off the Exploded view.';

/** Command palette: one "Walk in <room>" per room (an alcove is part of its room). */
export function walkCommands(plan: Plan): Cmd[] {
  if (explodedNow())
    return [
      {
        id: 'walk:exploded',
        group: 'Rooms',
        label: 'Walk through the home: turn off the Exploded view first',
        hay: 'walk walkthrough first person exploded view',
        meta: 'Walkthrough',
        run: () => useExploded.getState().setAmount(0),
      },
    ];
  return plan.rooms
    .filter((r) => !r.parent)
    .map((r): Cmd => ({
      id: `walk:${r.id}`,
      group: 'Rooms',
      label: `Walk in ${r.name}`,
      hay: `walk in ${r.name} walkthrough first person`,
      meta: 'Walkthrough',
      run: () => walkHere(r.id),
    }));
}

export const walkCommandProvider: ICommandProvider = {
  blocks: (ctx) => [{ slot: COMMAND_SLOT.walk, rows: walkCommands(ctx.plan) }],
};
