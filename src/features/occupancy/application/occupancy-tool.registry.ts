// Registers the Who is where tool in the tool registry (Tools sheet, mode bar pins, command palette); imported once by src/app/_shell/tools.registry.ts.
import { UsersThreeIcon } from '@phosphor-icons/react';
import { useOccupancyUi } from '@/features/occupancy/application/occupancy-ui.store';
import { registerTool } from '@/features/tools/application/tool-registry.store';

registerTool({
  id: 'occupancy',
  label: 'Who is where',
  hint: 'Rooms, evidence, privacy',
  keywords: 'people presence occupancy',
  icon: UsersThreeIcon,
  group: 'insight',
  run: () => useOccupancyUi.getState().setOpen(true),
  useActive: () => useOccupancyUi((s) => s.open),
});
