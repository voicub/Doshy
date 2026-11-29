'use client';
import type { Cmd } from '@/features/commands/domain/command.model';
import type { ICommandProvider } from '@/features/commands/domain/command-provider.service.interface';
import { actionRow } from '@/features/commands/domain/command-row.utils';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { showHeat } from '@/features/live/application/heatmap.store';
import { LIVE_LAYERS, useLiveLayer } from '@/features/live/application/live-layer.store';
import { HEAT_METRICS, METRICS } from '@/features/live/domain/heatmap.utils';
import { useStore } from '@/features/plans/application/plans.store';

const goLive = () => useStore.getState().setView('live');

/** One row per live layer, then one per heat map metric (and "off"). */
export function liveCommands(): Cmd[] {
  const out: Cmd[] = [];
  for (const l of LIVE_LAYERS)
    out.push(
      actionRow(`layer:${l}`, `Live layer: ${l}`, () => {
        goLive();
        useLiveLayer.getState().setLayer(l);
      }),
    );
  for (const m of [...HEAT_METRICS, 'off'] as const)
    out.push(
      actionRow(
        `heat:${m}`,
        `Heat map: ${m === 'off' ? 'Off' : METRICS[m].label}`,
        () => {
          goLive();
          showHeat(m);
        },
        m === 'off' ? 'No map on the floors' : 'Colours on the floors from your sensors',
      ),
    );
  return out;
}

/** The live feature in the palette: the live layers and the heat maps. */
export const liveCommandProvider: ICommandProvider = {
  blocks: () => [{ slot: COMMAND_SLOT.live, rows: liveCommands() }],
};
