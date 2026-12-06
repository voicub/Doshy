// The tools the shell itself owns: Settings (and its Data and backups and Graphics sections), the shortcuts, the command palette and the Scene popover
// (the strip's Scene button). Registered like a feature's tools; imported by tools.registry.ts.
import {
  DatabaseIcon,
  GearSixIcon,
  FilmSlateIcon,
  KeyboardIcon,
  MagnifyingGlassIcon,
  SlidersHorizontalIcon,
} from '@phosphor-icons/react';
import { openSettings, SETTINGS_KEYWORDS } from '@/core/lib/settings-ui.utils';
import { registerTool } from '@/features/tools/application/tool-registry.store';

registerTool({
  id: 'settings',
  label: 'Settings',
  hint: 'Appearance, accessibility, graphics, wall display, notifications, Home Assistant, backups',
  keywords: SETTINGS_KEYWORDS,
  icon: GearSixIcon,
  group: 'manage',
  run: () => openSettings(),
});
registerTool({
  id: 'data',
  label: 'Data and backups',
  hint: 'Versions, backups, files',
  keywords: 'export import everything backup restore',
  icon: DatabaseIcon,
  group: 'manage',
  run: () => openSettings('data'),
});
registerTool({
  id: 'graphics',
  label: 'Graphics',
  hint: 'Quality from Eco to Ultra, lighting from a real sky',
  keywords: 'graphics quality light ultra eco lighting real sky performance',
  icon: SlidersHorizontalIcon,
  group: 'manage',
  run: () => openSettings('graphics'),
});
registerTool({
  id: 'help',
  label: 'Shortcuts',
  hint: 'Every key the app answers to',
  keywords: 'keyboard shortcuts keys hotkeys help',
  icon: KeyboardIcon,
  group: 'manage',
  kiosk: false,
  hotkey: '?',
  panel: 'help',
});
registerTool({
  id: 'palette',
  label: 'Search and commands',
  hint: 'Rooms, lights, tools and settings in one box',
  keywords: 'command palette ask',
  icon: MagnifyingGlassIcon,
  group: 'manage',
  kiosk: false,
  palette: false,
  panel: 'palette',
});
registerTool({
  id: 'scene',
  label: 'Scene and sky',
  hint: 'Time of day, weather, season, surroundings, cut-away, cinema, compass',
  keywords:
    'cut-away tidy labels declutter cinema surroundings environment time of day weather wind season holiday sky compass north levels',
  icon: FilmSlateIcon,
  group: 'explore',
  modes: ['live'],
  panel: 'scene',
});
