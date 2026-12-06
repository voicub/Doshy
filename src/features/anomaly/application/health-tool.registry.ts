// Registers the Home health tool in the tool registry (Tools sheet, mode bar pins, command palette); imported once by src/app/_shell/tools.registry.ts.
import { HeartbeatIcon } from '@phosphor-icons/react';
import { useHealthUi } from '@/features/anomaly/application/health-ui.store';
import { registerTool } from '@/features/tools/application/tool-registry.store';

registerTool({
  id: 'homehealth',
  label: 'Home health',
  hint: 'Unusual sensors, leaks, mould, batteries',
  keywords: 'anomaly unusual problems',
  icon: HeartbeatIcon,
  group: 'insight',
  modes: ['live'],
  run: () => useHealthUi.getState().show(),
  useActive: () => useHealthUi((s) => s.open),
});
