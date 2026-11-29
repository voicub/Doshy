'use client';
import type { ICommandProvider } from '@/features/commands/domain/command-provider.service.interface';
import { actionRow } from '@/features/commands/domain/command-row.utils';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { useStore } from '@/features/plans/application/plans.store';

/** Notes on the plan: opens Plan mode with the annotate tool. */
export function openNotes() {
  const s = useStore.getState();
  s.setView('plan');
  s.setTool('annotate');
}

export const notesCommandProvider: ICommandProvider = {
  blocks: () => [
    {
      slot: COMMAND_SLOT.notes,
      rows: [
        actionRow('notes', 'Notes on the plan', openNotes, 'Notes, arrows, zones to remember'),
      ],
    },
  ],
};
