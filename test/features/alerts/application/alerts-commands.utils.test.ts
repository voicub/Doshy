import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PaletteContext } from '@/features/commands/domain/command.model';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { ALERT_MODE_LABEL, ALERT_MODES } from '@/features/alerts/domain/alerts.utils';

const acknowledge = vi.hoisted(() => vi.fn());
const setMode = vi.hoisted(() => vi.fn());
vi.mock('@/features/alerts/application/alerts.store', () => ({
  useAlerts: { getState: () => ({ acknowledge, setMode }) },
}));

import { alertsCommandProvider } from '@/features/alerts/application/alerts-commands.utils';

describe('the alerts commands of the palette', () => {
  beforeEach(() => vi.clearAllMocks());

  it('acknowledges first, then one row per mode, in the alerts slot', () => {
    const [block] = alertsCommandProvider.blocks({} as PaletteContext);

    expect(block.slot).toBe(COMMAND_SLOT.alerts);
    expect(block.rows.map((r) => [r.id, r.label])).toEqual([
      ['act:alerts:ack', 'Alerts: acknowledge all'],
      ...ALERT_MODES.map((m) => [`act:alerts:${m}`, `Alerts: ${ALERT_MODE_LABEL[m]}`]),
    ]);
  });

  it('running a row acknowledges or sets the mode', () => {
    const rows = alertsCommandProvider.blocks({} as PaletteContext)[0].rows;

    rows[0].run();
    rows[1].run();

    expect(acknowledge).toHaveBeenCalledTimes(1);
    expect(setMode).toHaveBeenCalledWith(ALERT_MODES[0]);
  });
});
