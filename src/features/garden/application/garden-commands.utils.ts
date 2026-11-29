'use client';
import type { ICommandProvider } from '@/features/commands/domain/command-provider.service.interface';
import { actionRow } from '@/features/commands/domain/command-row.utils';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { openLines } from './lines-ui.store';

/** The four "Garden lines" rows: each opens the lines tool with one kind picked. */
export function gardenLinesCommands() {
  return [
    actionRow(
      'lines:road',
      'Garden lines: road',
      () => openLines((ui) => ui.pickPath('road_asphalt')),
      'Draw a road on the plan',
    ),
    actionRow(
      'lines:walkway',
      'Garden lines: walkway',
      () => openLines((ui) => ui.pickPath('walk_paved')),
      'Draw a footpath on the plan',
    ),
    actionRow(
      'lines:fence',
      'Garden lines: fence',
      () => openLines((ui) => ui.pickFence('fence_picket')),
      'Draw a fence on the plan',
    ),
    actionRow(
      'lines:lights',
      'Garden lines: street lights',
      () => openLines((ui) => ui.pickLight('light_street')),
      'Lamps along a line',
    ),
  ];
}

export const gardenCommandProvider: ICommandProvider = {
  blocks: () => [{ slot: COMMAND_SLOT.gardenLines, rows: gardenLinesCommands() }],
};
