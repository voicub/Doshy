'use client';
import type { ICommandProvider } from '@/features/commands/domain/command-provider.service.interface';
import { actionRow } from '@/features/commands/domain/command-row.utils';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { useMapUi } from './map.store';

export const mapCommandProvider: ICommandProvider = {
  blocks: () => [
    {
      slot: COMMAND_SLOT.map,
      rows: [
        actionRow(
          'map',
          'Open the map',
          () => useMapUi.getState().show(),
          'Zones and people on a real map; add and change zones',
        ),
      ],
    },
  ],
};
