import { TIER_LABEL, TIER_ORDER, useQuality } from '@/core/lib/quality.store';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import type { ICommandProvider } from '@/features/commands/domain/command-provider.service.interface';
import { actionRow } from '@/features/commands/domain/command-row.utils';
import { themeCommands } from './theme-commands.utils';

/**
 * The palette rows that belong to no other feature: asking in plain words, the themes, the panels the shell opens for a row
 * (entities, climate, data, graphics, Plex, statistics, the shortcuts), the graphics quality choices and "Open device card...".
 */
export const appCommandProvider: ICommandProvider = {
  blocks: ({ handlers: h, quality, narrow }) => [
    {
      slot: COMMAND_SLOT.ask,
      rows: [
        {
          id: 'act:ask',
          group: 'Actions',
          label: 'Ask Doshy...',
          hay: 'Ask Doshy type a command say voice turn off the lights close curtains set temperature is the window open',
          meta: 'Type a command',
          run: () => narrow('ask'),
          stay: true,
        },
      ],
    },
    { slot: COMMAND_SLOT.theme, rows: themeCommands() },
    {
      slot: COMMAND_SLOT.browse,
      rows: [
        actionRow('entities', 'All entities...', () => h.onBrowser(), 'E'),
        actionRow('climate', 'Climate', h.onClimate, 'H'),
      ],
    },
    {
      slot: COMMAND_SLOT.data,
      rows: [actionRow('data', 'Data and backups...', h.onData, 'Versions, backups, files')],
    },
    {
      slot: COMMAND_SLOT.importAll,
      rows: [actionRow('import-all', 'Import everything...', h.onData, 'Opens Data and backups')],
    },
    {
      slot: COMMAND_SLOT.graphics,
      rows: [
        actionRow('graphics', 'Graphics quality...', h.onGraphics, 'Light to Ultra'),
        actionRow(
          'lighting',
          'Lighting: real sky...',
          h.onGraphics,
          'Opens Graphics; light from a real sky',
        ),
      ],
    },
    {
      slot: COMMAND_SLOT.quality,
      rows: (['auto', ...TIER_ORDER] as const).map((c) =>
        actionRow(
          `graphics:${c}`,
          `Graphics: ${c === 'auto' ? 'Automatic' : TIER_LABEL[c]}`,
          () => useQuality.getState().choose(c),
          c === quality ? 'Current' : undefined,
        ),
      ),
    },
    {
      slot: COMMAND_SLOT.plex,
      rows: [
        actionRow('plex', 'Plex / Bedroom TV', h.onPlex, 'P'),
        actionRow('stats', 'Open statistics', h.onStats, 'S'),
      ],
    },
    {
      slot: COMMAND_SLOT.cards,
      rows: [
        {
          id: 'act:cards',
          group: 'Actions',
          label: 'Open device card...',
          hay: 'Open device card... Linked devices',
          meta: 'Linked devices',
          run: () => narrow('cards'),
          stay: true,
        },
      ],
    },
    { slot: COMMAND_SLOT.help, rows: [actionRow('help', 'Keyboard shortcuts', h.onHelp, '?')] },
  ],
};
