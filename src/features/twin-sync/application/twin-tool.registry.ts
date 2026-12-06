// Registers the Twin health and Sync tools in the tool registry (Tools sheet, mode bar pins, command palette); imported once by src/app/_shell/tools.registry.ts.
import { CirclesThreePlusIcon, StethoscopeIcon } from '@phosphor-icons/react';
import { useTwinUi } from '@/features/twin-sync/application/twin-ui.store';
import { registerTool } from '@/features/tools/application/tool-registry.store';

registerTool({
  id: 'twin-health',
  label: 'Twin health',
  hint: 'Does the plan match Home Assistant? Broken links, missing devices',
  keywords: 'twin digital plan matches rooms areas',
  icon: StethoscopeIcon,
  group: 'insight',
  modes: ['live'],
  run: () => useTwinUi.getState().show('health'),
  useActive: () => useTwinUi((s) => s.open),
});

// the palette already has "Sync plan from Home Assistant" (src/features/twin-sync/application/twin-commands.utils.ts)
registerTool({
  id: 'twin-sync',
  label: 'Sync from Home Assistant',
  hint: 'Add floors, rooms and devices from Home Assistant to the plan',
  icon: CirclesThreePlusIcon,
  group: 'edit',
  modes: ['plan', 'ha'],
  needs: 'regular',
  palette: false,
  run: () => useTwinUi.getState().show('sync'),
});
