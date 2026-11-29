'use client';
import type { ICommandProvider } from '@/features/commands/domain/command-provider.service.interface';
import { actionRow } from '@/features/commands/domain/command-row.utils';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { useStore } from '@/features/plans/application/plans.store';

/** Measure on the plan: opens Plan mode with the ruler tool. */
export function measureOnPlan() {
  const s = useStore.getState();
  s.setView('plan');
  s.setTool('ruler');
}

export const measureCommandProvider: ICommandProvider = {
  blocks: () => [
    {
      slot: COMMAND_SLOT.measure,
      rows: [
        actionRow(
          'measure',
          'Measure on the plan',
          measureOnPlan,
          'Distances, wall lengths, does it fit',
        ),
      ],
    },
  ],
};
