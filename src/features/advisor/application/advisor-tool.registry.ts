// Registers the Advisor tool in the tool registry (Tools sheet, mode bar pins, command palette); imported once by src/app/_shell/tools.registry.ts.
import { LightbulbFilamentIcon } from '@phosphor-icons/react';
import { useAdvisorUi } from '@/features/advisor/application/advisor-ui.store';
import { registerTool } from '@/features/tools/application/tool-registry.store';

registerTool({
  id: 'advisor',
  label: 'Advisor',
  hint: 'Cost, comfort, best appliance time, solar',
  keywords: 'energy prices tips forecast reminders',
  icon: LightbulbFilamentIcon,
  group: 'control',
  modes: ['live'],
  run: () => useAdvisorUi.getState().show(),
  useActive: () => useAdvisorUi((s) => s.open),
});
