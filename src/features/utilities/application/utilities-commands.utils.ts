'use client';
import type { ICommandProvider } from '@/features/commands/domain/command-provider.service.interface';
import { actionRow } from '@/features/commands/domain/command-row.utils';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { useStore } from '@/features/plans/application/plans.store';

/** Pipes: water and gas: opens Plan mode with the pipes tool. */
export function openPipes() {
  const s = useStore.getState();
  s.setView('plan');
  s.setTool('pipes');
}

export const utilitiesCommandProvider: ICommandProvider = {
  blocks: () => [
    {
      slot: COMMAND_SLOT.pipes,
      rows: [
        actionRow(
          'pipes',
          'Pipes: water and gas',
          openPipes,
          'Draw utility lines and place shut-off valves',
        ),
      ],
    },
  ],
};
