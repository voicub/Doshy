// Registers the Events tool (command palette only: the Layers sheet's Events tab is its door); imported once by src/app/_shell/tools.registry.ts.
import { ListBulletsIcon } from '@phosphor-icons/react';
import { useLayersUi } from '@/features/time-machine/application/layers-ui.store';
import { registerTool } from '@/features/tools/application/tool-registry.store';

registerTool({
  id: 'events',
  label: 'Events',
  hint: 'Doors, motion, appliances and heating',
  keywords: 'timeline log feed layers',
  icon: ListBulletsIcon,
  group: 'insight',
  modes: ['live'],
  tile: false,
  run: () => useLayersUi.getState().show('events'),
  useActive: () => useLayersUi((s) => s.open && s.tab === 'events'),
});
