// Registers the Maintenance tool in the tool registry (Tools sheet, mode bar pins, command palette); imported once by src/app/_shell/tools.registry.ts.
import { WrenchIcon } from '@phosphor-icons/react';
import {
  openMaintenance,
  useMaintenanceUi,
} from '@/features/maintenance/application/maintenance-ui.store';
import { registerTool } from '@/features/tools/application/tool-registry.store';

registerTool({
  id: 'maintenance',
  label: 'Maintenance',
  hint: 'Upkeep, batteries, filters and recurring tasks',
  keywords: 'due tasks reminders',
  icon: WrenchIcon,
  group: 'insight',
  run: () => openMaintenance(),
  useActive: () => useMaintenanceUi((s) => s.open),
  useBadge: () => useMaintenanceUi((s) => s.board.counts.now),
});
