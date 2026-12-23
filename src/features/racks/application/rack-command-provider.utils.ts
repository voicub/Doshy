import type { ICommandProvider } from '@/features/commands/domain/command-provider.service.interface';
import { actionRow } from '@/features/commands/domain/command-row.utils';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { rackCommands } from './rack-commands.utils';

/** The racks in the command palette: one `Open rack <name>` per rack of the plan (the rows come from rack-commands.utils.ts, the same list the Tools sheet may use). */
export const rackCommandProvider: ICommandProvider = {
  modes: ['all'],
  blocks: ({ plan }) => [
    {
      slot: COMMAND_SLOT.racks,
      rows: rackCommands(plan).map((c) =>
        actionRow(c.id, c.label, c.run, 'Rack, servers and network gear'),
      ),
    },
  ],
};
