// The tools the shell itself owns: the panels the dashboard holds (Data and backups, Graphics), the Display settings, the shortcuts, the command palette and the Scene popover
// (the strip's Scene button). Registered like a feature's tools; imported by tools.registry.ts.
import {
  DatabaseIcon,
  FilmSlateIcon,
  KeyboardIcon,
  MagnifyingGlassIcon,
  MonitorIcon,
  SlidersHorizontalIcon,
} from '@phosphor-icons/react';
import { openDisplaySettings } from '@/core/lib/display-ui.utils';
import { registerTool } from '@/features/tools/application/tool-registry.store';

registerTool({
  id: 'data',
  label: 'Data and backups',
  hint: 'Versions, backups, files',
  keywords: 'export import everything backup restore',
  icon: DatabaseIcon,
  group: 'manage',
  panel: 'data',
});
registerTool({
  id: 'graphics',
  label: 'Graphics',
  hint: 'Quality from Eco to Ultra, lighting from a real sky',
  keywords: 'graphics quality light ultra eco lighting real sky performance',
  icon: SlidersHorizontalIcon,
  group: 'manage',
  panel: 'graphics',
});
registerTool({
  id: 'display',
  label: 'Display',
  hint: 'Theme, layout, interface size, full screen, screensaver',
  keywords: 'appearance theme colours dark light text size layout screensaver wake lock',
  icon: MonitorIcon,
  group: 'manage',
  run: openDisplaySettings,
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
