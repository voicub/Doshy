'use client';
import type { Cmd } from '@/features/commands/domain/command.model';
import type { ICommandProvider } from '@/features/commands/domain/command-provider.service.interface';
import { actionRow } from '@/features/commands/domain/command-row.utils';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { useReplay } from '@/features/replay/application/replay.store';
import { useStore } from '@/features/plans/application/plans.store';

/** "History replay": back to Live, then the replay bar. */
export function replayCommands(): Cmd[] {
  return [
    actionRow(
      'history',
      'History replay',
      () => {
        useStore.getState().setView('live');
        useReplay.getState().show();
      },
      'Y',
    ),
  ];
}

/** The replay feature in the palette. */
export const replayCommandProvider: ICommandProvider = {
  blocks: () => [{ slot: COMMAND_SLOT.history, rows: replayCommands() }],
};
