'use client';
import type { ICommandProvider } from '@/features/commands/domain/command-provider.service.interface';
import { actionRow } from '@/features/commands/domain/command-row.utils';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { usePeopleUi } from './people-ui.store';

export const presenceCommandProvider: ICommandProvider = {
  blocks: () => [
    {
      slot: COMMAND_SLOT.people,
      rows: [
        actionRow(
          'people',
          'People: choose who shows up in the home',
          () => usePeopleUi.getState().setOpen(true),
          'Colours, letters, rooms',
        ),
      ],
    },
  ],
};
