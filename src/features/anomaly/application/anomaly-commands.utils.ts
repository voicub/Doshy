import type { ICommandProvider } from '@/features/commands/domain/command-provider.service.interface';
import { actionRow } from '@/features/commands/domain/command-row.utils';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { useHealthUi } from '@/features/anomaly/application/health-ui.store';

/** The anomaly feature in the palette: Home health. */
export const anomalyCommandProvider: ICommandProvider = {
  blocks: () => [
    {
      slot: COMMAND_SLOT.health,
      rows: [
        actionRow(
          'homehealth',
          'Home health',
          () => useHealthUi.getState().show(),
          'Unusual sensors, leaks, mould, batteries',
        ),
      ],
    },
  ],
};
