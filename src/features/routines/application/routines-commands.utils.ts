import type { Cmd } from '@/features/commands/domain/command.model';
import type { ICommandProvider } from '@/features/commands/domain/command-provider.service.interface';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { useRoutinesUi } from '@/features/routines/application/routines-ui.store';

/** "Find routines...": opens the routines panel. */
export function routinesCommands(): Cmd[] {
  return [
    {
      id: 'act:routines',
      group: 'Actions',
      label: 'Find routines...',
      hay: 'Find routines habits patterns suggest automations repeated same time every night weekday automatic ideas history',
      meta: "From your home's own history",
      run: () => useRoutinesUi.getState().show(),
    },
  ];
}

export const routinesCommandProvider: ICommandProvider = {
  blocks: () => [{ slot: COMMAND_SLOT.routines, rows: routinesCommands() }],
};
