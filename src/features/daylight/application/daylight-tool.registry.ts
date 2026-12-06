// Registers the Sunlight tool in the tool registry (Tools sheet, mode bar pins, command palette); imported once by src/app/_shell/tools.registry.ts.
import { SunHorizonIcon } from '@phosphor-icons/react';
import { registerTool } from '@/features/tools/application/tool-registry.store';

registerTool({
  id: 'daylight',
  label: 'Sunlight',
  hint: 'Sun path and hours of direct sun in a room',
  keywords: 'sunlight in this room sun path',
  icon: SunHorizonIcon,
  group: 'explore',
  modes: ['live', 'plan'],
  panel: 'daylight',
});
