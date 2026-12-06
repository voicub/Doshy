// Registers the Statistics tool in the tool registry (Tools sheet, mode bar pins, command palette); imported once by src/app/_shell/tools.registry.ts.
import { ChartLineIcon } from '@phosphor-icons/react';
import { registerTool } from '@/features/tools/application/tool-registry.store';

registerTool({
  id: 'stats',
  label: 'Statistics',
  hint: 'Charts of power, temperature and more over time',
  keywords: 'charts graphs history open statistics',
  icon: ChartLineIcon,
  group: 'home',
  modes: ['live'],
  hotkey: 'S',
  panel: 'stats',
});
