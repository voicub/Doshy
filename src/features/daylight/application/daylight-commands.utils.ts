'use client';
import type { ICommandProvider } from '@/features/commands/domain/command-provider.service.interface';
import { actionRow } from '@/features/commands/domain/command-row.utils';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { useStore } from '@/features/plans/application/plans.store';

/** The panel lives in plan or live mode; a mode change closes the open panel, so when coming from another mode open it once the change has settled. */
export function openDaylight(open: () => void) {
  const s = useStore.getState();
  const v = s.view;
  if (v === 'plan' || v === 'live') open();
  else {
    s.setView('live');
    setTimeout(open, 0);
  }
}

export const daylightCommandProvider: ICommandProvider = {
  blocks: (ctx) => [
    {
      slot: COMMAND_SLOT.daylight,
      rows: [
        actionRow(
          'daylight',
          'Sunlight in this room...',
          () => openDaylight(ctx.handlers.onDaylight),
          'Sun path, hours of direct sun',
        ),
      ],
    },
  ],
};
