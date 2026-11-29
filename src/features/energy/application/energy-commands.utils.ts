'use client';
import type { Cmd } from '@/features/commands/domain/command.model';
import type { ICommandProvider } from '@/features/commands/domain/command-provider.service.interface';
import { actionRow } from '@/features/commands/domain/command-row.utils';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { useEnergyUi } from '@/features/energy/application/energy-ui.store';
import { useStore } from '@/features/plans/application/plans.store';
import type { View } from '@/features/plans/domain/plan-view-state.model';

/** "Energy: open" and "Energy sources...". The Energy panel lives in Live mode and a mode change closes it, so from another mode it opens once the change has settled. */
export function energyCommands(view: View): Cmd[] {
  const energy = (setup: boolean) => {
    const open = () =>
      setup ? useEnergyUi.getState().openSetup() : useEnergyUi.getState().set(true);
    if (view === 'live') open();
    else {
      useStore.getState().setView('live');
      setTimeout(open, 0);
    }
  };
  return [
    actionRow('energy', 'Energy: open', () => energy(false), 'N'),
    actionRow(
      'energy-sources',
      'Energy sources...',
      () => energy(true),
      'Solar, grid, battery, car charger, price',
    ),
  ];
}

/** The energy feature in the palette. */
export const energyCommandProvider: ICommandProvider = {
  blocks: (ctx) => [{ slot: COMMAND_SLOT.energy, rows: energyCommands(ctx.view) }],
};
