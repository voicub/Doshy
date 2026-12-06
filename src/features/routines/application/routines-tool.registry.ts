// Registers the Routines tool in the tool registry (Tools sheet, mode bar pins, command palette); imported once by src/app/_shell/tools.registry.ts.
import { RepeatIcon } from '@phosphor-icons/react';
import { useRoutinesUi } from '@/features/routines/application/routines-ui.store';
import { registerTool } from '@/features/tools/application/tool-registry.store';

registerTool({
  id: 'routines',
  label: 'Routines',
  hint: "Habits found in your home's own history",
  keywords:
    'find routines habits patterns suggest automations repeated same time every night weekday automatic ideas',
  icon: RepeatIcon,
  group: 'control',
  modes: ['live'],
  run: () => useRoutinesUi.getState().show(),
  useActive: () => useRoutinesUi((s) => s.open),
});
