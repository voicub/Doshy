import type { Cmd } from '@/features/commands/domain/command.model';
import type { ICommandProvider } from '@/features/commands/domain/command-provider.service.interface';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import type { Plan } from '@/features/plans/domain/plan.model';
import { walkHere } from './walk.store';

/** Command palette: one "Walk in <room>" per room (an alcove is part of its room). */
export function walkCommands(plan: Plan): Cmd[] {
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
