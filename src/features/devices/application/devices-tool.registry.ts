// Registers the Entities and TV tools in the tool registry (Tools sheet, mode bar pins, command palette); imported once by src/app/_shell/tools.registry.ts.
import { ListMagnifyingGlassIcon, TelevisionIcon } from '@phosphor-icons/react';
import { registerTool } from '@/features/tools/application/tool-registry.store';

registerTool({
  id: 'entities',
  label: 'Entities',
  hint: 'Every Home Assistant entity, searchable',
  keywords: 'all entities devices browser list',
  icon: ListMagnifyingGlassIcon,
  group: 'control',
  modes: ['live', 'ha'],
  kiosk: false,
  hotkey: 'E',
  panel: 'browser',
});

registerTool({
  id: 'plex',
  label: 'TV',
  hint: 'Plex and the TV in the plan',
  keywords: 'plex bedroom tv television',
  icon: TelevisionIcon,
  group: 'home',
  modes: ['live'],
  needs: 'tv',
  hotkey: 'P',
  panel: 'plex',
});
