import { describe, expect, it } from 'vitest';
import { useTheme } from '@/core/lib/theme.store';
import { STATUS_PALETTES, THEME_CHOICES } from '@/core/lib/theme.utils';
import { themeCommands } from '@/features/commands/application/theme-commands.utils';

describe('themeCommands', () => {
  it('lists one row per theme then one per status palette, marking what is stored', () => {
    const { settings } = useTheme.getState();
    const rows = themeCommands();
    expect(rows.map((r) => r.id)).toEqual([
      ...THEME_CHOICES.map((c) => `act:theme:${c}`),
      ...STATUS_PALETTES.map((p) => `act:status:${p}`),
    ]);
    expect(rows.filter((r) => r.meta === 'Current').map((r) => r.id)).toEqual([
      `act:theme:${settings.theme}`,
      `act:status:${settings.status}`,
    ]);
  });
});
