'use client';
import type { Cmd } from '@/features/commands/domain/command.model';
import type { ICommandProvider } from '@/features/commands/domain/command-provider.service.interface';
import { actionRow } from '@/features/commands/domain/command-row.utils';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { useAlerts } from '@/features/alerts/application/alerts.store';
import { ALERT_MODE_LABEL, ALERT_MODES } from '@/features/alerts/domain/alerts.utils';

/** Acknowledge everything, then one row per alert mode. */
export function alertsCommands(): Cmd[] {
  return [
    actionRow(
      'alerts:ack',
      'Alerts: acknowledge all',
      () => useAlerts.getState().acknowledge(),
      'Silence what is showing',
    ),
    ...ALERT_MODES.map((m) =>
      actionRow(
        `alerts:${m}`,
        `Alerts: ${ALERT_MODE_LABEL[m]}`,
        () => useAlerts.getState().setMode(m),
        'Leak, smoke, alarm, open doors',
      ),
    ),
  ];
}

/** The alerts feature in the palette. */
export const alertsCommandProvider: ICommandProvider = {
  blocks: () => [{ slot: COMMAND_SLOT.alerts, rows: alertsCommands() }],
};
