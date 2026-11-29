import type { Cmd } from '@/features/commands/domain/command.model';
import type { ICommandProvider } from '@/features/commands/domain/command-provider.service.interface';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { useArrivalUi } from './arrival-ui.store';

/** Command palette: open the sheet on "Welcome home..." or on "Goodbye...". */
export function arrivalCommands(): Cmd[] {
  return [
    {
      id: 'act:arrival',
      group: 'Actions',
      label: 'Welcome home...',
      hay: 'welcome home arrival light my way choreography entrance garden lights',
      meta: 'Arrival choreography',
      run: () => useArrivalUi.getState().open('arrival'),
    },
    {
      id: 'act:departure',
      group: 'Actions',
      label: 'Goodbye...',
      hay: 'goodbye departure everybody leaves lights off curtains eco front door',
      meta: 'Departure choreography',
      run: () => useArrivalUi.getState().open('departure'),
    },
  ];
}

export const arrivalCommandProvider: ICommandProvider = {
  blocks: () => [{ slot: COMMAND_SLOT.arrival, rows: arrivalCommands() }],
};
