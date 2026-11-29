import type { Cmd } from '@/features/commands/domain/command.model';
import type { ICommandProvider } from '@/features/commands/domain/command-provider.service.interface';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { useAutomationUi } from '@/features/automations/application/automation-ui.store';

/** "Automations...": opens the automations panel. */
export function automationsCommands(): Cmd[] {
  return [
    {
      id: 'act:automations',
      group: 'Actions',
      label: 'Automations...',
      hay: 'Automations make it do something notify me turn off when no motion close curtains sun scene at time Doshy automations',
      meta: 'Made by Doshy',
      run: () => useAutomationUi.getState().show(),
    },
  ];
}

export const automationsCommandProvider: ICommandProvider = {
  blocks: () => [{ slot: COMMAND_SLOT.automations, rows: automationsCommands() }],
};
