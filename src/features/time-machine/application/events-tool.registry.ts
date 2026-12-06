// Registers the Events tool in the tool registry (Tools sheet, mode bar pins, command palette); imported once by src/app/_shell/tools.registry.ts.
import { ListBulletsIcon } from '@phosphor-icons/react';
import { useEventsUi } from '@/features/time-machine/application/events-ui.store';
import { registerTool } from '@/features/tools/application/tool-registry.store';

registerTool({
  id: 'events',
  label: 'Events',
  hint: 'Doors, motion, appliances and heating',
  keywords: 'timeline log feed',
  icon: ListBulletsIcon,
  group: 'insight',
  modes: ['live'],
  run: () => useEventsUi.getState().show(),
  useActive: () => useEventsUi((s) => s.open),
});
