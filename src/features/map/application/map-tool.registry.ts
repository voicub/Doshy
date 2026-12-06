// Registers the Map tool in the tool registry (Tools sheet, mode bar pins, command palette); imported once by src/app/_shell/tools.registry.ts.
import { MapPinAreaIcon } from '@phosphor-icons/react';
import { registerTool } from '@/features/tools/application/tool-registry.store';
import { useMapUi } from './map.store';

registerTool({
  id: 'map',
  label: 'Map',
  hint: 'Zones and people on a real map; add and change zones',
  keywords: 'open the map zones people places',
  icon: MapPinAreaIcon,
  group: 'explore',
  modes: ['live', 'ha'],
  run: () => useMapUi.getState().show(),
  useActive: () => useMapUi((s) => s.open),
});
