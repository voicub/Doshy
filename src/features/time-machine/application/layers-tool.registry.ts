// Registers the Layers tool (Tools sheet, mode bar pins, command palette); imported once by src/app/_shell/tools.registry.ts. The Layers pill of the Live view is the usual door.
import { StackIcon } from '@phosphor-icons/react';
import { useLayersUi } from '@/features/time-machine/application/layers-ui.store';
import { registerTool } from '@/features/tools/application/tool-registry.store';

registerTool({
  id: 'layers',
  label: 'Layers',
  hint: 'Heat, people, power and pipes on the house, history and events',
  keywords:
    'overlay heat map temperature humidity co2 light noise presence power pipes circuits water network wifi overheating leaks time machine replay yesterday past events timeline',
  icon: StackIcon,
  group: 'explore',
  modes: ['live'],
  run: (how) => (how === 'open' ? useLayersUi.getState().show() : useLayersUi.getState().toggle()),
  useActive: () => useLayersUi((s) => s.open),
});
