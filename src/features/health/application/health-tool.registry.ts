// Registers the Health tool in the tool registry (Tools sheet, mode bar pins, command palette); imported once by src/app/_shell/tools.registry.ts.
import { HeartStraightIcon } from '@phosphor-icons/react';
import { useHealthUi } from '@/features/health/application/health-ui.store';
import { registerTool } from '@/features/tools/application/tool-registry.store';

registerTool({
  id: 'health',
  label: 'Health',
  hint: 'Steps, heart, sleep of the people in the home',
  keywords: 'open health people steps heart rate sleep activity rings weight apple health fitness',
  icon: HeartStraightIcon,
  group: 'insight',
  run: () => useHealthUi.getState().show(),
  useActive: () => useHealthUi((s) => s.open),
});
