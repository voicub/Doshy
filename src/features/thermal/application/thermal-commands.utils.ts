'use client';
import type { Cmd } from '@/features/commands/domain/command.model';
import type { ICommandProvider } from '@/features/commands/domain/command-provider.service.interface';
import { actionRow } from '@/features/commands/domain/command-row.utils';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { useActivePlan } from '@/features/plans/application/active-plan.store';
import { useStore } from '@/features/plans/application/plans.store';
import { useOverlayLayers } from '@/features/time-machine/application/overlay-layers.store';
import {
  RANGE_HOURS,
  THERMAL_DEFS,
  type RangeKey,
} from '@/features/thermal/domain/thermal-metrics.utils';
import { THERMAL_METRICS } from '@/features/thermal/domain/thermal.model';
import { useThermalUi } from './thermal-ui.store';

const RANGE_ROWS = Object.keys(RANGE_HOURS) as Exclude<RangeKey, 'now'>[];

/** Goes to the Live view and makes sure the layer is on (it is not switched off when it already is). */
function showLayer(id: string, group: 'analysis' | 'infrastructure'): void {
  useStore.getState().setView('live');
  const plan = useActivePlan.getState().id;
  if (plan === null) return;
  const layers = useOverlayLayers.getState();
  if (!layers.byPlan[plan]?.on.includes(id)) layers.toggle(plan, id, group);
}

/** One row per metric of the Rooms layer and per range, the heat leak and overheating layers, and the three thermal panels. */
export function thermalCommands(): Cmd[] {
  const ui = () => useThermalUi.getState();
  const rows: Cmd[] = [];
  for (const m of THERMAL_METRICS)
    rows.push(
      actionRow(
        `climate:${m}`,
        `Room climate: ${THERMAL_DEFS[m].label}`,
        () => {
          showLayer('room-climate', 'analysis');
          ui().setMetric(m);
        },
        'Colour every room by its sensor',
      ),
    );
  for (const r of RANGE_ROWS)
    rows.push(
      actionRow(
        `climate-range:${r}`,
        `Room climate: last ${r === '24h' ? '24 hours' : r === '7d' ? '7 days' : '30 days'}`,
        () => {
          showLayer('room-climate', 'analysis');
          ui().setRange(r);
        },
      ),
    );
  rows.push(
    actionRow(
      'climate-hours',
      'Room climate: hours by day',
      () => {
        showLayer('room-climate', 'analysis');
        ui().open('hours');
      },
      'A room over 24 hours and 7 days',
    ),
    actionRow(
      'climate-why',
      'Why was it cold?',
      () => {
        showLayer('room-climate', 'analysis');
        ui().setMetric('temperature');
        ui().open('why');
      },
      'Probable causes: window, heating, outdoor cold',
    ),
    actionRow(
      'leaks',
      'Heat leaks: show open windows and doors',
      () => showLayer('heat-leaks', 'infrastructure'),
      'Heat lost through open windows',
    ),
    actionRow(
      'overheat',
      'Overheating: which rooms get too warm',
      () => {
        showLayer('overheating', 'analysis');
        ui().open('overheat');
      },
      'Sun through the windows, hours above the limit',
    ),
  );
  return rows;
}

/** The thermal layers in the palette. */
export const thermalCommandProvider: ICommandProvider = {
  blocks: () => [{ slot: COMMAND_SLOT.live, rows: thermalCommands() }],
};
