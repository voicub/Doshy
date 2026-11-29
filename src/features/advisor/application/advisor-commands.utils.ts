import type { ICommandProvider } from '@/features/commands/domain/command-provider.service.interface';
import { actionRow } from '@/features/commands/domain/command-row.utils';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { useAdvisorUi } from '@/features/advisor/application/advisor-ui.store';

/** The advisor feature in the palette: the Advisor panel. */
export const advisorCommandProvider: ICommandProvider = {
  blocks: () => [
    {
      slot: COMMAND_SLOT.advisor,
      rows: [
        actionRow(
          'advisor',
          'Advisor',
          () => useAdvisorUi.getState().show(),
          'Cost, comfort, best appliance time, solar',
        ),
      ],
    },
  ],
};
