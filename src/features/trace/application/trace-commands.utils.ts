'use client';
import type { ICommandProvider } from '@/features/commands/domain/command-provider.service.interface';
import { actionRow } from '@/features/commands/domain/command-row.utils';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { useStore } from '@/features/plans/application/plans.store';

/** The panel lives in plan mode; a mode change closes the open panel, so when coming from another mode open it once the change has settled. */
export function openTrace(open: () => void) {
  const s = useStore.getState();
  const v = s.view;
  if (v === 'plan') open();
  else {
    s.setView('plan');
    setTimeout(open, 0);
  }
}

export const traceCommandProvider: ICommandProvider = {
  blocks: (ctx) => [
    {
      slot: COMMAND_SLOT.trace,
      rows: [
        actionRow(
          'trace',
          'Floor plan image to trace over...',
          () => openTrace(ctx.handlers.onTrace),
          'Photo or scan under the plan',
        ),
      ],
    },
  ],
};
